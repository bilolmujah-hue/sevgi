"""Private, per-home radio. No static mount. Audio is streamed only via authenticated endpoints.

Saqlash: SEVGI_RADIO_DIR berilsa loyihadan tashqaridagi papka (SQLite), aks holda PostgreSQL."""
from contextlib import closing, contextmanager
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time

from starlette.concurrency import run_in_threadpool

LIMIT = 15 * 1024 * 1024
HOME_LIMIT = 100 * 1024 * 1024  # bitta uyning hamma qo'shiqlari
MAX_SONGS = 20
MIME = {'mp3': 'audio/mpeg', 'm4a': 'audio/mp4', 'ogg': 'audio/ogg'}
BUILTIN = ('0', '1', '2')


def _mp3(data):
    i = 0
    if data.startswith(b'ID3') and len(data) >= 10:
        i = 10
        for byte in data[6:10]:
            if byte > 127:
                return False
        i += sum(byte << shift for byte, shift in zip(data[6:10], [21,14,7,0]))
    for _ in range(3):
        if i+4 > len(data) or data[i] != 255 or data[i+1] & 0xe6 != 0xe2:
            return False
        ver, rate, freq = (data[i+1]>>3)&3, data[i+2]>>4, (data[i+2]>>2)&3
        if ver == 1 or rate in (0,15) or freq == 3:
            return False
        rates = (0,32,40,48,56,64,80,96,112,128,160,192,224,256,320) if ver == 3 else (0,8,16,24,32,40,48,56,64,80,96,112,128,144,160)
        hz = (44100,48000,32000)[freq] // {3:1, 2:2, 0:4}[ver]
        i += (144000 if ver == 3 else 72000)*rates[rate]//hz + ((data[i+2]>>1)&1)
    return i <= len(data)


def _m4a(data):
    if data[4:8] != b'ftyp':
        return False
    i = 0
    audio = samples = False
    while i+8 <= len(data):
        size = int.from_bytes(data[i:i+4], 'big')
        tag = data[i+4:i+8]
        if size < 8 or i+size > len(data):
            return False
        if tag == b'mdat' and size > 100:
            samples = True
        if tag == b'moov':
            header = data[i:i+size]
            audio = b'soun' in header and b'vide' not in header and (b'mp4a' in header or b'alac' in header)
        i += size
    return samples and audio and i == len(data)


def _ogg(data):
    if not data.startswith(b'OggS\0') or len(data)<64 or data[26]==0:
        return False
    i=27+data[26]
    j=i+sum(data[27:i])
    return data[i:].startswith((b'OpusHead',b'\x01vorbis')) and data[j:j+5]==b'OggS\0'


def validate(name, data):
    if not data or len(data)>LIMIT:
        raise ValueError('Qo‘shiq 15 MB dan oshmasin')
    ext=name.rsplit('.',1)[-1].lower()
    if ext not in MIME or not {'mp3':_mp3,'m4a':_m4a,'ogg':_ogg}[ext](data):
        raise ValueError('MP3, M4A yoki OGG audio fayl kerak')
    title=re.split(r'[/\\]',name)[-1].rsplit('.',1)[0]
    title=re.sub(r'[<>\x00-\x1f]', '', title).strip()[:120]
    return title or 'Qo‘shiq',MIME[ext]


@contextmanager
def db():
    root = Path(os.environ['SEVGI_RADIO_DIR']).resolve()
    if root.is_relative_to(Path(__file__).resolve().parent):
        raise ValueError('Radio papkasini loyihadan tashqarida tanlang')
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    with closing(sqlite3.connect(root/'radio.sqlite3')) as con, con:
        con.row_factory=sqlite3.Row
        con.execute('CREATE TABLE IF NOT EXISTS songs(owner INTEGER, uid TEXT PRIMARY KEY, title TEXT, mime TEXT, data BLOB)')
        con.execute('CREATE INDEX IF NOT EXISTS songs_home ON songs(owner)')
        con.execute('CREATE TABLE IF NOT EXISTS player(owner INTEGER PRIMARY KEY, uid TEXT, playing INTEGER, offset REAL, stamp REAL)')
        con.execute('BEGIN IMMEDIATE')
        yield con


def check_space(count, used, size):
    """Yangi qo'shiq uyga sig'adimi (ikkala saqlash usuli uchun bir xil qoida)"""
    if count>=MAX_SONGS:
        raise ValueError('Uyda 20 ta qo‘shiq bor')
    if used+size>HOME_LIMIT:
        raise ValueError('Uydagi qo‘shiqlar jami 100 MB dan oshmasin. Avval keraksizini o‘chiring')


def step(owner, songs, row, action, uid, now):
    """Radio mantig'i, saqlash usuliga bog'liq emas. Qaytaradi: (holat, o'chiriladigan uid yoki None)"""
    ids=[*BUILTIN,*(s['uid'] for s in songs)]
    current,playing,offset,stamp=(row['uid'],bool(row['playing']),row['offset'],row['stamp']) if row else ('0',False,0,0)
    removed=None
    if action=='remove':
        if uid not in ids[3:]:
            raise ValueError('Qo‘shiq topilmadi')
        removed=uid
        songs=[s for s in songs if s['uid']!=uid]
        if current==uid:
            current,playing,offset,stamp='0',False,0,now
    elif action=='next':
        current,playing,offset,stamp=ids[(ids.index(current)+1)%len(ids)],True,0,now
    elif action=='play':
        if uid not in ids:
            raise ValueError('Qo‘shiq topilmadi')
        current,playing,offset,stamp=uid,True,0,now
    elif action=='pause' and playing:
        offset,playing,stamp=offset+max(0,now-stamp),False,now
    elif action=='resume' and not playing:
        playing,stamp=True,now
    elif action not in ('state','resume','pause'):
        raise ValueError('Noma’lum boshqaruv')
    return dict(songs=songs,uid=current,playing=playing,offset=offset,stamp=stamp,now=now,owner=owner),removed


# ---------------------------------------------------------------- lokal papka (SQLite)
def add(owner,name,data,seed=False):
    if seed and name.lower().endswith('.mp3') and _m4a(data):
        name = name[:-4]+'.m4a'
    # Only the owner's explicitly imported local files may use the WebM container.
    if (seed and data.startswith(bytes.fromhex('1a45dfa3')) and b'webm' in data[:64]
            and b'A_OPUS' in data[:4096] and b'OpusHead' in data[:4096] and b'V_' not in data[:4096]
            and len(data)<=LIMIT):
        title,mime=Path(name).stem[:120],'audio/webm'
    else:
        title,mime=validate(name,data)
    with db() as con:
        if seed and con.execute('SELECT 1 FROM songs WHERE owner=? AND title=?',(owner,title)).fetchone():
            return
        check_space(*con.execute('SELECT count(*),coalesce(sum(length(data)),0) FROM songs WHERE owner=?',(owner,)).fetchone(),len(data))
        uid=secrets.token_hex(16)
        con.execute('INSERT INTO songs VALUES(?,?,?,?,?)',(owner,uid,title,mime,data))
        return uid


def read(owner,uid):
    with db() as con:
        return con.execute('SELECT mime,data FROM songs WHERE owner=? AND uid=?',(owner,uid)).fetchone()


def control(owner,action='state',uid=None):
    with db() as con:
        songs=[dict(r) for r in con.execute('SELECT uid,title FROM songs WHERE owner=? ORDER BY rowid',(owner,))]
        row=con.execute('SELECT * FROM player WHERE owner=?',(owner,)).fetchone()
        state,removed=step(owner,songs,row,action,uid,time.time())
        if removed:
            con.execute('DELETE FROM songs WHERE uid=? AND owner=?',(removed,owner))
        if action!='state':
            con.execute('INSERT OR REPLACE INTO player VALUES(?,?,?,?,?)',(owner,state['uid'],state['playing'],state['offset'],state['stamp']))
        return state


# ---------------------------------------------------------------- saqlash joyini tanlash
# SEVGI_RADIO_DIR berilsa lokal papka, aks holda PostgreSQL (database.Database.radio_*).
def use_folder():
    return bool(os.environ.get('SEVGI_RADIO_DIR'))


async def home_control(store,owner,action='state',uid=None):
    if use_folder():
        return await run_in_threadpool(control,owner,action,uid)
    return await store.radio_control(owner,action,uid)


async def home_add(store,owner,name,data):
    if use_folder():
        return await run_in_threadpool(add,owner,name,data)
    title,mime=await run_in_threadpool(validate,name,data)
    return await store.radio_add(owner,title,mime,data)


async def home_read(store,owner,uid):
    if use_folder():
        return await run_in_threadpool(read,owner,uid)
    return await store.radio_read(owner,uid)
