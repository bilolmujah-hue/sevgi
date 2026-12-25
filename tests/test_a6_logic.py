import unittest
import json
import home_food as food
from home_layout import blocks_path


class GoodsTests(unittest.TestCase):
    def test_three_recipes_and_failed_cooking(self):
        stock = food.pantry(None)
        self.assertEqual(food.consume(stock, "osh"), 0)
        before = dict(stock["stock"])
        with self.assertRaises(ValueError):
            food.consume(stock, "osh")
        self.assertEqual(before, stock["stock"])
        food.consume(stock, "lagmon")
        food.consume(stock, "tuxum")
        self.assertEqual(stock["stock"]["tuxum"], 0)
        self.assertEqual(food.pantry(None)["stock"]["tuxum"], 2)

    def test_replay_and_individual_bags(self):
        state = food.pantry(None)
        self.assertEqual(food.checkout(state,42,"order",{"sabzi":2}),3000)
        state = food.pantry(json.dumps(state))
        self.assertEqual(food.checkout(state,42,"order",{"sabzi":2}),0)
        with self.assertRaises(ValueError):
            food.checkout(state,42,"order",{"sabzi":1})
        food.unpack(state,43)
        self.assertEqual(state["stock"]["sabzi"],2)
        food.unpack(state,42)
        food.unpack(state,42)
        self.assertEqual(state["stock"]["sabzi"],4)
        self.assertEqual(food.checkout(state,42,"order",{"sabzi":2}),0)

    def test_invalid(self):
        for cart in [{},{"bepul":2},{"sut":-1},{"olma":999999999},{"olma":True}]:
            with self.assertRaises(ValueError):
                food.checkout(food.pantry(None),42,"test",cart)

    def test_entrances(self):
        for x,z in [(6.89,-1.42),(7.5,-5.8),(6.6,-3),(17.4,-3.15),(16,-4.4)]:
            self.assertTrue(blocks_path("plant",x,z,1))
            self.assertFalse(blocks_path("rug_red",x,z,1))
        self.assertFalse(blocks_path("sofa_big",13,-3.9,0))
        self.assertTrue(blocks_path("sofa_big",10,-3,2))
        self.assertTrue(blocks_path("lamp",float("nan"),-3,0))
