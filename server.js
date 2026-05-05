import express from 'express'

const app = express()
const port = 8000

// Allow cross-origin requests from the Vite frontend
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204)
  }
  next()
})

let sensorData = {
  temperature: 25.5,
  motion: 0,
  gas: 150,
  distance: 45,
  obstacle: 0
}

setInterval(() => {
  sensorData = {
    temperature: Number((20 + Math.random() * 15).toFixed(1)),
    motion: Math.random() > 0.7 ? 1 : 0,
    gas: Math.floor(100 + Math.random() * 200),
    distance: Math.floor(10 + Math.random() * 90),
    obstacle: Math.random() > 0.8 ? 1 : 0
  }
}, 2000)

app.get('/latest-data', (req, res) => {
  res.json(sensorData)
})

app.listen(port, () => {
  console.log(`IoT sensor server running at http://localhost:${port}`)
})