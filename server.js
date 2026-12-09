const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const rootDir = __dirname;

app.use(express.static(rootDir, { extensions: ['html'] }));

app.get('/', (req, res) => {
  res.sendFile(path.join(rootDir, 'index.html'));
});

app.use((req, res) => {
  res.status(404).sendFile(path.join(rootDir, '404.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`HP Exam Hub server listening on http://${HOST}:${PORT}`);
});
