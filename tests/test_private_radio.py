import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import home_radio as radio


class RadioTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env=patch.dict(os.environ, SEVGI_RADIO_DIR=tmp.name)
        env.start()
        self.addCleanup(env.stop)

    def test_position_shared_across_restart(self):
        with patch('home_radio.time.time',return_value=100):
            radio.control(42,'play','1')
        with patch('home_radio.time.time',return_value=104.37):
            self.assertAlmostEqual(radio.control(42,'pause')['offset'],4.37)
        with patch('home_radio.time.time',return_value=109):
            self.assertEqual(radio.control(42,'resume')['stamp'],109)
            self.assertEqual(radio.control(42,'next')['uid'],'2')
            self.assertFalse(radio.control(43)['playing'])

    def test_reject_invalid_files(self):
        for name,data in [('x.mp3',b'ID3'),('x.m4a',b'0000ftyp'),('x.ogg',b'OggS'),('x.html',b'<html>'),('x.mp3',bytes(radio.LIMIT+1))]:
            with self.assertRaises(ValueError):
                radio.add(42,name,data)
        self.assertEqual(radio.control(42)['songs'],[])

    def test_limit_and_isolation(self):
        # File store tests use inert bytes. Content validation is tested separately.
        with patch('home_radio.validate',return_value=('test','audio/mpeg')):
            keys=[radio.add(42,'test.mp3',b'test') for i in range(20)]
            with self.assertRaises(ValueError):
                radio.add(42,'test.mp3',b'test')
        self.assertIsNone(radio.read(43,keys[0]))
        self.assertEqual(radio.read(42,keys[0])['data'],b'test')
        with self.assertRaises(ValueError):
            radio.control(43,'remove',keys[0])
        radio.control(42,'play',keys[0])
        self.assertFalse(radio.control(42,'remove',keys[0])['playing'])
        self.assertIsNone(radio.read(42,keys[0]))

    def test_home_total_limit(self):
        with patch('home_radio.validate',return_value=('test','audio/mpeg')),patch('home_radio.HOME_LIMIT',10):
            first=radio.add(42,'a.mp3',b'123456')
            radio.add(42,'b.mp3',b'1234')  # aynan chegara
            with self.assertRaisesRegex(ValueError,'100 MB'):
                radio.add(42,'c.mp3',b'1')
            radio.add(43,'c.mp3',b'1')  # boshqa uyga ta'sir qilmaydi
            radio.control(42,'remove',first)
            radio.add(42,'c.mp3',b'1')

    @unittest.skipUnless(os.getenv('SEVGI_A5_IMPORT'),'A5 manbasi berilmagan')
    def test_private_files(self):
        files=list(Path(os.environ['SEVGI_A5_IMPORT']).glob('*.mp3'))
        self.assertEqual(len(files),3)
        for f in files:
            key=radio.add(42,f.name,f.read_bytes(),seed=True)
            self.assertEqual(radio.read(42,key)['data'],f.read_bytes())
        self.assertEqual(len(radio.control(42)['songs']),3)

