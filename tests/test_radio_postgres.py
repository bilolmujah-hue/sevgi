"""
Radio haqiqiy PostgreSQL'da: jadvallar, SQL, chegaralar, bir vaqtdagi so'rovlar.
Baza berilmasa o'tkazib yuboriladi. Alohida vaqtinchalik sxemada ishlaydi, oxirida o'chiradi:

    SEVGI_TEST_PG=postgresql://postgres@127.0.0.1:55432/postgres python -m unittest tests.test_radio_postgres
"""

import asyncio
import os
import secrets
import sys
import unittest
from unittest.mock import patch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.update({"BOT_TOKEN": "123:TEST", "ADMIN_ID": "1", "DATABASE_URL": "postgresql://x/y", "JWT_SECRET": "test-secret"})

import asyncpg  # noqa: E402

import database  # noqa: E402
import home_radio as radio  # noqa: E402

URL = os.environ.get("SEVGI_TEST_PG")


@unittest.skipUnless(URL, "SEVGI_TEST_PG berilmagan")
class RadioPostgresTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.schema = "radio_test_" + secrets.token_hex(6)
        self.admin = await asyncpg.connect(URL)
        self.addAsyncCleanup(self.admin.close)
        await self.admin.execute(f"CREATE SCHEMA {self.schema}")
        self.addAsyncCleanup(self.admin.execute, f"DROP SCHEMA {self.schema} CASCADE")
        await self.open()
        env = patch.dict(os.environ)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("SEVGI_RADIO_DIR", None)

    async def open(self):
        self.db = database.Database()
        self.db.pool = await asyncpg.create_pool(URL, min_size=1, max_size=10, server_settings={"search_path": self.schema})
        self.addAsyncCleanup(self.db.pool.close)
        await self.db.create_tables()

    async def add(self, owner, data=b"test", title="test"):
        return await self.db.radio_add(owner, title, "audio/mpeg", data)

    async def test_upgrade_keeps_old_data(self):
        p = self.db.pool
        await p.execute("DROP TABLE home_radio_songs, home_radio_state")  # yangilanishdan oldingi baza
        await p.execute("INSERT INTO users (chat_id, ism) VALUES (42, 'Ali')")
        await p.execute("INSERT INTO properties (key, price, owner_chat_id, furniture_json) VALUES ('apt-5-18', 0, 42, '{\"items\": [1]}')")
        before = [await p.fetch("SELECT * FROM users"), await p.fetch("SELECT * FROM properties")]
        await self.db.create_tables()
        uid = await self.add(42)
        await self.db.create_tables()  # keyingi deploy
        self.assertEqual(before, [await p.fetch("SELECT * FROM users"), await p.fetch("SELECT * FROM properties")])
        self.assertEqual((await self.db.radio_read(42, uid))["data"], b"test")

    async def test_state_survives_restart(self):
        big = secrets.token_bytes(radio.LIMIT)  # eng katta fayl baytma-bayt qaytadi
        uid = await self.add(42, big)
        with patch("home_radio.time.time", return_value=100.25):
            await radio.home_control(self.db, 42, "play", uid)
        await self.db.pool.close()
        await self.open()
        with patch("home_radio.time.time", return_value=104.5):
            s = await radio.home_control(self.db, 42, "pause")
        self.assertEqual((s["uid"], s["playing"], s["offset"]), (uid, False, 4.25))
        self.assertEqual((await radio.home_read(self.db, 42, uid))["data"], big)
        self.assertEqual((await radio.home_control(self.db, 42, "next"))["uid"], "0")

    async def test_isolation_and_remove(self):
        uid = await self.add(42)
        self.assertIsNone(await self.db.radio_read(43, uid))
        with self.assertRaises(ValueError):
            await self.db.radio_control(43, "remove", uid)
        await self.db.radio_control(42, "play", uid)
        s = await self.db.radio_control(42, "remove", uid)
        self.assertEqual((s["songs"], s["uid"], s["playing"]), ([], "0", False))
        self.assertIsNone(await self.db.radio_read(42, uid))

    async def test_limits_hold_under_concurrency(self):
        with patch("home_radio.HOME_LIMIT", 35):
            r = await asyncio.gather(*(self.add(42, b"0123456789") for _ in range(12)), return_exceptions=True)
        self.assertEqual(sum(isinstance(x, str) for x in r), 3)
        self.assertTrue(all(isinstance(x, (str, ValueError)) for x in r), r)
        r = await asyncio.gather(*(self.add(43) for _ in range(25)), return_exceptions=True)
        self.assertEqual(sum(isinstance(x, str) for x in r), radio.MAX_SONGS)
        self.assertEqual(len((await self.db.radio_control(43))["songs"]), radio.MAX_SONGS)


if __name__ == "__main__":
    unittest.main()
