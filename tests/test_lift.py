import unittest
import game_lift as lift


class LiftTests(unittest.TestCase):
    def setUp(self):
        lift.rooms.clear()
        lift.position("r", 42, [6000,12,5993])

    def send(self, op, t, user=42, floor=1, room="r"):
        return lift.command(room,user,{"building":"home","op":op,"floor":floor},t)

    def test_trip_and_rejoin(self):
        self.assertIsNone(self.send("call",1000,room="other"))
        self.assertIsNone(self.send("select",1000))
        self.assertTrue(self.send("call",1000)["trip"]["open"])
        lift.position("r",42,[6000,12,5991])
        self.assertIsNone(self.send("select",1900,floor=13))
        trip = self.send("select",2000)["trip"]
        self.assertEqual((trip["start"],trip["to"]),(5,1))
        self.assertTrue(5000 <= trip["ms"] <= 8000)
        self.assertEqual(lift.snapshots("r")[0]["trip"],trip)
        self.assertIsNone(self.send("call",3333))
        self.assertIsNone(self.send("open",9000))
        lift.position("r",42,[6000,0,5991])
        self.assertFalse(self.send("close",10000)["trip"]["open"])
        lift.depart("r",42,True)
        self.assertFalse(lift.snapshots("r"))

    def test_two_people_and_obstruction(self):
        self.send("call",1000)
        lift.position("r",42,[6000,12,5991])
        lift.position("r",43,[6000,12,5992])
        self.assertIsNone(self.send("select",2000))
        lift.position("r",43,[6000.5,12,5991])
        self.assertTrue(self.send("select",2100,43))
        lift.position("r",43,[6000,12,5992.12])
        self.assertEqual(self.send("sensor",2500,43)["trip"]["to"],5)
        self.assertIsNone(self.send("sensor",3100,44))

    def test_mall_and_office(self):
        for k, (first, count, h, x, z) in lift.BUILDINGS.items():
            lift.position("r",42,[x,(first-1)*h,z+1])
            self.assertTrue(lift.command("r",42,{"building":k,"op":"call"},1000))
            lift.position("r",42,[x,(first-1)*h,z-1])
            self.assertTrue(lift.command("r",42,{"building":k,"op":"select","floor":count},2000))

if __name__ == "__main__":
    unittest.main()
