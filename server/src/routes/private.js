const express = require("express");
const router = express.Router();
const PrivateMessage = require("../models/PrivateMessage");

router.get("/:user1/:user2", async (req, res) => {
  try {
    const { user1, user2 } = req.params;

    const msgs = await PrivateMessage.find({
      $or: [
        { from_user: user1, to_user: user2 },
        { from_user: user2, to_user: user1 }
      ]
    })
      .sort({ date_sent: 1 })
      .limit(200);

    res.json(msgs);
  } catch (err) {
    res.status(500).json({ message: "Failed to load private messages" });
  }
});

module.exports = router;
