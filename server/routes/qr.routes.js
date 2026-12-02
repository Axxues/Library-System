const router = require('express').Router();
const QRCode = require('qrcode');

router.get('/:code', async (req, res) => {
  res.type('image/png').send(await QRCode.toBuffer(req.params.code));
});

module.exports = router;
