const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' })); // covers send ~150KB base64 bodies

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/catalog', require('./routes/catalog.routes'));
app.use('/api/copies', require('./routes/copies.routes'));
app.use('/api/patrons', require('./routes/patrons.routes'));
app.use('/api/patrons', require('./routes/recommendations.routes'));
app.use('/api/loans', require('./routes/loans.routes'));
app.use('/api/qr', require('./routes/qr.routes'));
app.use('/api/circulation', require('./routes/circulation.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/profile', require('./routes/profile.routes'));

module.exports = app;
