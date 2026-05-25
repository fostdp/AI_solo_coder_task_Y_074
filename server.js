const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const DATA_FILE = path.join(__dirname, 'records.json');

function readRecords() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = fs.readFileSync(DATA_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.error('读取记录失败:', e);
  }
  return [];
}

function saveRecords(records) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));
  } catch (e) {
    console.error('保存记录失败:', e);
  }
}

app.post('/api/record', (req, res) => {
  const { lightIntensity, wavelength, membranePotential, neurotransmitter, score, timestamp } = req.body;
  const records = readRecords();
  records.push({
    id: Date.now(),
    lightIntensity,
    wavelength,
    membranePotential,
    neurotransmitter,
    score,
    timestamp: timestamp || new Date().toISOString()
  });
  saveRecords(records);
  res.json({ success: true, message: '记录保存成功' });
});

app.get('/api/records', (req, res) => {
  const records = readRecords();
  res.json(records);
});

app.delete('/api/records', (req, res) => {
  saveRecords([]);
  res.json({ success: true, message: '记录已清空' });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
