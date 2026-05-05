import { useState, useEffect } from 'react';
import './App.css';

function App() {
  const [sensorData, setSensorData] = useState({
    temperature: '--',
    humidity: '--',
    heatIndex: '--',
    motion: 0,
    gas: 0,
    gasDelta: 0,
    distance: 0,
    velocity: 0,
    obstacle: 0,
    ts: '--'
  });
  
  const [history, setHistory] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState('Never');
  const [theme, setTheme] = useState('dark');
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [sensorEvaluation, setSensorEvaluation] = useState({});

  const tabs = ['Dashboard', 'Sensors', 'Logs', 'Settings'];
  const tabDescriptions = {
    Dashboard: 'A polished realtime overview of the most important sensors, network status, and system health.',
    Sensors: 'Review every sensor value, evaluate status for each device metric, and identify issues instantly.',
    Logs: 'Monitor event history, incoming payloads, and recent connection activity from the API.',
    Settings: 'Change theme mode, diagnostics behavior, and dashboard preferences.',
  };

  const sensorList = [
    { key: 'temperature', label: 'Temperature', unit: '°C', good: [18, 27] },
    { key: 'humidity', label: 'Humidity', unit: '%', good: [30, 60] },
    { key: 'heatIndex', label: 'Heat Index', unit: '°C', good: [18, 27] },
    { key: 'motion', label: 'Motion', unit: '', good: [0, 0] },
    { key: 'gas', label: 'Gas Level', unit: 'ADC', good: [0, 180] },
    { key: 'gasDelta', label: 'Gas Trend', unit: 'Δ', good: [-5, 5] },
    { key: 'distance', label: 'Distance', unit: 'cm', good: [0, 80] },
    { key: 'velocity', label: 'Velocity', unit: 'cm/s', good: [-5, 5] },
    { key: 'obstacle', label: 'Obstacle', unit: '', good: [0, 0] },
  ];

  const evaluateSensor = (key, value) => {
    const definition = sensorList.find(item => item.key === key);
    if (!definition || value === '--' || value === null || value === undefined || Number.isNaN(Number(value))) {
      return 'No Data';
    }

    const numeric = Number(value);
    if (definition.key === 'motion' || definition.key === 'obstacle') {
      return numeric === 0 ? 'Clear / Safe' : 'Alert';
    }

    const [min, max] = definition.good;
    if (numeric < min || numeric > max) {
      return numeric < min ? 'Below range' : 'Above range';
    }
    return 'Normal';
  };

  const evaluateAllSensors = () => {
    const results = {};
    sensorList.forEach(sensor => {
      results[sensor.key] = evaluateSensor(sensor.key, sensorData[sensor.key]);
    });
    setSensorEvaluation(results);
  };

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    document.body.classList.toggle('theme-light', theme === 'light');
    document.body.classList.toggle('theme-dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch('http://localhost:8000/latest-data');
        if (response.ok) {
          const data = await response.json();
          
          const newTemp = data.temperature != null ? Number(data.temperature).toFixed(1) : '--';
          const newGas = data.gas != null ? data.gas : 0;

          setSensorData({
            temperature: newTemp,
            humidity: data.humidity != null ? Number(data.humidity).toFixed(1) : '--',
            heatIndex: data.heatIndex != null ? Number(data.heatIndex).toFixed(1) : '--',
            motion: data.motion != null ? data.motion : 0,
            gas: newGas,
            gasDelta: data.gasDelta != null ? data.gasDelta : 0,
            distance: data.distance != null ? data.distance : 0,
            velocity: data.velocity != null ? data.velocity : 0,
            obstacle: data.obstacle != null ? data.obstacle : 0,
            ts: data.ts || '--'
          });

          // Update History for the Graph
          setHistory(prev => {
            const newHistory = [...prev, { temp: Number(newTemp) || 0, gas: newGas }];
            if (newHistory.length > 20) newHistory.shift(); 
            return newHistory;
          });

          setIsConnected(true);
          setLastUpdate(new Date().toLocaleTimeString());
        } else {
          setIsConnected(false);
        }
      } catch (error) {
        setIsConnected(false);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, []);

  // --- Dynamic Visual Calculations ---
  
  const gasMax = 400; 
  const gasPercent = Math.min((sensorData.gas / gasMax) * 100, 100);
  const gaugeCircumference = Math.PI * 40;
  const gaugeOffset = gaugeCircumference - (gasPercent / 100) * gaugeCircumference;

  const distMax = 100;
  const distPercent = Math.min((sensorData.distance / distMax) * 100, 100);
  const donutGradient = `conic-gradient(#2ecc71 0% ${distPercent}%, #444 ${distPercent}% 100%)`;

  const heatIndexNum = Number(sensorData.heatIndex) || 0;
  const heatPercent = Math.min(Math.max((heatIndexNum / 50) * 100, 0), 100);

  const generateGraphPoints = (dataKey, maxValue) => {
    if (history.length < 2) return "0,100 100,100"; 
    return history.map((point, index) => {
      const x = (index / (20 - 1)) * 100; 
      const y = 100 - (Math.min(point[dataKey] / maxValue, 1) * 100); 
      return `${x},${y}`;
    }).join(' ');
  };

  return (
    <div className={`app-container ${theme === 'dark' ? 'theme-dark' : 'theme-light brutal'}`}>
      {/* Top Navigation */}
      <nav className="top-nav">
        <div className="nav-left">
          <div className="logo">
            <span className="logo-icon">🛡️</span>
            <span className="logo-text">IoT SecureDash</span>
          </div>
          <div className="nav-links">
            {tabs.map(tab => (
              <div
                key={tab}
                className={`nav-link ${activeTab === tab ? 'active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </div>
            ))}
          </div>
        </div>
        <div className="nav-right">
          <span className="nav-time" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <span className={`status-dot ${isConnected ? 'connected' : 'error'}`} style={{display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: isConnected ? '#2ecc71' : '#e74c3c', marginRight: 8}}></span>
            {lastUpdate}
          </span>
        </div>
      </nav>

      <div className="sub-header">
        <div>
          <h2>{activeTab}</h2>
          <p className="page-description">{tabDescriptions[activeTab]}</p>
        </div>
        <div className="header-actions">
          <button className="icon-btn">⊞</button>
          <button className="icon-btn">↩</button>
          <button className="icon-btn">🔒</button>
          <button className="icon-btn">🔔</button>
          <button className="icon-btn">🖥</button>
          <button className="theme-toggle-btn" onClick={toggleTheme}>
            {theme === 'dark' ? 'LIGHT' : 'DARK MODE'}
          </button>
        </div>
      </div>

      <div className="dashboard-grid">
        
        {activeTab === 'Dashboard' && (
          <>
            {/* Gas Card */}
            <Card title="Gas / Air Quality" className="span-2">
          <div className="gauge-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', height: '100%' }}>
            <div style={{ position: 'relative', width: '100%', maxWidth: '220px', textAlign: 'center' }}>
              <svg viewBox="0 0 100 50" className="gauge-svg" style={{ overflow: 'visible' }}>
                <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#333" strokeWidth="15" strokeLinecap="round" />
                <path 
                  d="M 10 50 A 40 40 0 0 1 90 50" 
                  fill="none" 
                  stroke={sensorData.gas > 250 ? '#e74c3c' : sensorData.gas > 150 ? '#f39c12' : '#2ecc71'} 
                  strokeWidth="15" 
                  strokeLinecap="round" 
                  style={{
                    strokeDasharray: gaugeCircumference,
                    strokeDashoffset: gaugeOffset,
                    transition: 'stroke-dashoffset 0.5s ease-in-out, stroke 0.5s'
                  }}
                />
              </svg>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '-25px', fontVariantNumeric: 'tabular-nums' }}>
                {sensorData.gas}
              </div>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', maxWidth: '220px', fontSize: '0.8rem', color: '#666', marginTop: '10px' }}>
              <span>0</span>
              <span>ADC</span>
              <span>{gasMax}</span>
            </div>
            {/* Added Fixed Width to Trend Text to prevent shifting */}
            <div style={{ textAlign: 'center', marginTop: '15px', fontSize: '12px', color: '#aaa', fontVariantNumeric: 'tabular-nums', display: 'inline-block', minWidth: '150px' }}>
               Trend: {sensorData.gasDelta > 5 ? '🔺 Rising Fast' : sensorData.gasDelta < -5 ? '🔻 Clearing' : '➖ Stable'} ({sensorData.gasDelta})
            </div>
          </div>
        </Card>

        {/* Bennett University Map */}
        <Card title="Deployment Location" className="span-2">
          <div style={{ width: '100%', height: '100%', minHeight: '140px', borderRadius: '8px', overflow: 'hidden' }}>
            <iframe 
              title="Bennett University Map"
              width="100%" 
              height="100%" 
              style={{ border: 0, minHeight: '140px' }} 
              loading="lazy" 
              allowFullScreen 
              referrerPolicy="no-referrer-when-downgrade"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3507.9592983191724!2d77.58197827533037!3d28.450646475764614!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x390cbf94deb6bc39%3A0x7ba6bedc9a2b537f!2sBennett%20University!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin"
            ></iframe>
          </div>
        </Card>

        {/* Room Climate */}
        <Card title="Room Climate" dropdown>
          <div className="value-display">
            <span className="value-label">DHT11 Temp:</span>
            <div className="value-huge text-green" style={{ fontVariantNumeric: 'tabular-nums' }}>{sensorData.temperature}°C</div>
            
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '15px', borderTop: '1px solid #333', paddingTop: '10px' }}>
              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: '10px', color: '#888', display: 'block' }}>HUMIDITY</span>
                <span style={{ fontSize: '14px', color: '#3498db', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>{sensorData.humidity}%</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Motion Detection */}
        <Card title="Motion Detection" dropdown>
          <div className="value-display">
            <span className="value-label">PIR Status:</span>
            {/* THE FIX: Added display inline-block and minWidth to lock the size */}
            <div className={`value-huge ${sensorData.motion === 1 ? 'text-green' : 'text-gray'}`} style={{ fontSize: '32px', marginTop: '10px', display: 'inline-block', minWidth: '180px', textAlign: 'center' }}>
              {sensorData.motion === 1 ? 'DETECTED' : 'CLEAR'}
            </div>
          </div>
        </Card>

        <Card title="Thermal Comfort (Feels Like)" className="span-2">
          <div style={{ padding: '15px 10px', display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ color: '#3498db', fontSize: '12px', fontWeight: 'bold' }}>0°C</span>
              <span style={{ color: '#fff', fontSize: '18px', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>{sensorData.heatIndex}°C</span>
              <span style={{ color: '#e74c3c', fontSize: '12px', fontWeight: 'bold' }}>50°C</span>
            </div>
            
            <div style={{ 
              width: '100%', 
              height: '12px', 
              background: 'linear-gradient(to right, #3498db 0%, #2ecc71 40%, #f39c12 70%, #e74c3c 100%)', 
              borderRadius: '6px', 
              position: 'relative',
              boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.5)'
            }}>
              <div style={{
                position: 'absolute', left: `${heatPercent}%`, top: '-6px', bottom: '-6px', width: '6px',
                background: '#ffffff', border: '1px solid #333', borderRadius: '3px',
                boxShadow: '0 0 8px rgba(0,0,0,0.8)', transition: 'left 0.5s ease-in-out', transform: 'translateX(-50%)'
              }}></div>
            </div>

            <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '13px', color: '#aaa' }}>
              Zone: <strong style={{ color: heatIndexNum >= 35 ? '#e74c3c' : heatIndexNum >= 27 ? '#f39c12' : '#2ecc71' }}>
                {heatIndexNum >= 35 ? 'Dangerously Hot ⚠️' : heatIndexNum >= 27 ? 'Warm / Caution' : 'Comfortable ✅'}
              </strong>
            </div>
          </div>
        </Card>

        {/* LIVE HISTORICAL GRAPH */}
        <Card title="Live Data Streams" className="span-2">
          <div className="chart-legend" style={{ display: 'flex', justifyContent: 'center', gap: '15px', marginBottom: '10px', fontSize: '12px' }}>
            <span className="legend-item"><span style={{ display:'inline-block', width: '8px', height: '8px', background: '#2ecc71', borderRadius: '50%', marginRight:'5px'}}></span> Temp (Max 50°C)</span>
            <span className="legend-item"><span style={{ display:'inline-block', width: '8px', height: '8px', background: '#e74c3c', borderRadius: '50%', marginRight:'5px'}}></span> Gas (Max {gasMax})</span>
          </div>
          <div className="chart-area" style={{ position: 'relative', height: '100px', width: '100%' }}>
            {/* Background Grid Lines */}
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderBottom: '1px solid #333', borderLeft: '1px solid #333' }}>
               <div style={{ borderTop: '1px dashed #333', position: 'absolute', top: '25%', width: '100%' }}></div>
               <div style={{ borderTop: '1px dashed #333', position: 'absolute', top: '50%', width: '100%' }}></div>
               <div style={{ borderTop: '1px dashed #333', position: 'absolute', top: '75%', width: '100%' }}></div>
            </div>
            
            <svg preserveAspectRatio="none" viewBox="0 0 100 100" style={{ width: '100%', height: '100%', position: 'absolute' }}>
              {/* Temperature Line */}
              <polyline 
                points={generateGraphPoints('temp', 50)} 
                fill="none" stroke="#2ecc71" strokeWidth="2" strokeLinejoin="round" 
                style={{ transition: 'all 0.3s' }}
              />
              {/* Gas Line */}
              <polyline 
                points={generateGraphPoints('gas', gasMax)} 
                fill="none" stroke="#e74c3c" strokeWidth="2" strokeLinejoin="round" 
                style={{ transition: 'all 0.3s' }}
              />
            </svg>
          </div>
          <div className="x-axis" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#666', marginTop: '5px' }}>
            <span>-40s</span><span>-30s</span><span>-20s</span><span>-10s</span><span>Live</span>
          </div>
        </Card>

        <Card title="Distance (Sonar)" className="span-2">
          <div className="donut-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div className="donut-chart" style={{ background: donutGradient, transition: 'background 0.5s ease-in-out' }}>
              <div className="donut-center" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {sensorData.distance}
                <span style={{ fontSize: '12px', color: '#666', display: 'block', marginTop: '-10px' }}>cm</span>
              </div>
            </div>
            <div style={{ marginTop: '15px', fontSize: '13px', color: '#aaa', textAlign: 'center' }}>
              <span className="value-label" style={{ display: 'block', marginBottom: '4px' }}>Target Velocity:</span>
              {/* THE FIX: Added display inline-block and minWidth */}
              <span style={{ color: sensorData.velocity !== 0 ? '#f39c12' : '#7f8c8d', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums', display: 'inline-block', minWidth: '160px', textAlign: 'center' }}>
                {sensorData.velocity > 0 ? `Approaching (${sensorData.velocity} cm/s)` : 
                 sensorData.velocity < 0 ? `Retreating (${Math.abs(sensorData.velocity)} cm/s)` : 
                 "Stationary"}
              </span>
            </div>
          </div>
        </Card>

        <Card title="Raw Diagnostics View" className="span-4">
          <div className="controls-container">
            <SliderControl label="Temp" value={sensorData.temperature} max="50" isZero={sensorData.temperature === 0 || sensorData.temperature === '--'} />
            <SliderControl label="Humidity" value={sensorData.humidity} max="100" isZero={sensorData.humidity === 0 || sensorData.humidity === '--'} />
            <SliderControl label="Distance" value={sensorData.distance} max={distMax} isZero={sensorData.distance === 0} />
            <SliderControl label="Speed" value={Math.abs(sensorData.velocity)} max="50" isZero={sensorData.velocity === 0} />
            <SliderControl label="Gas ADC" value={sensorData.gas} max={gasMax} isZero={sensorData.gas === 0} />
          </div>
        </Card>

        {/* Obstacle Alert */}
        <Card title="Obstacle Alert" dropdown className="span-1">
          <div className="toggle-container">
            <div className={`toggle-switch ${sensorData.obstacle === 1 ? 'active' : 'inactive'}`}>
              <div className="toggle-knob"></div>
            </div>
            {/* THE FIX: Added display inline-block and minWidth to lock the size */}
            <span className={`toggle-status ${sensorData.obstacle === 1 ? 'text-green' : 'text-gray'}`} style={{ display: 'inline-block', minWidth: '100px', textAlign: 'center' }}>
              {sensorData.obstacle === 1 ? 'BLOCKED' : 'CLEAR'}
            </span>
          </div>
        </Card>

        <Card title="System Armed" dropdown className="span-1">
          <div className="toggle-container">
            <div className="toggle-switch active">
              <div className="toggle-knob"></div>
            </div>
            {/* Adding same fix here just to be safe in case you ever make it toggleable to "OFF" */}
            <span className="toggle-status text-green" style={{ display: 'inline-block', minWidth: '100px', textAlign: 'center' }}>ON</span>
          </div>
        </Card>
          </>
        )}

        {activeTab === 'Sensors' && (
          <>
            <Card title="Sensor Evaluation" className="span-4">
              <div className="sensor-evaluation-header">
                <button className="sensor-evaluate-btn" onClick={evaluateAllSensors}>Evaluate All Sensors</button>
                <span className="sensor-evaluation-note">Tap any row to refresh individual status.</span>
              </div>
              <div className="sensor-table-wrapper">
                <table className="sensor-table">
                  <thead>
                    <tr>
                      <th>Sensor</th>
                      <th>Value</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sensorList.map(sensor => {
                      const value = sensorData[sensor.key];
                      const status = sensorEvaluation[sensor.key] || evaluateSensor(sensor.key, value);
                      return (
                        <tr key={sensor.key}>
                          <td>{sensor.label}</td>
                          <td>{value === '--' ? '––' : `${value}${sensor.unit}`}</td>
                          <td className={`sensor-status ${status === 'Normal' ? 'good' : status === 'No Data' ? 'neutral' : 'alert'}`}>
                            {status}
                          </td>
                          <td>
                            <button className="sensor-evaluate-btn compact" onClick={() => setSensorEvaluation(prev => ({ ...prev, [sensor.key]: evaluateSensor(sensor.key, value) }))}>
                              Evaluate
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Sensor Summary" className="span-2">
              <div className="value-display">
                <span className="value-label">Last update</span>
                <div className="value-huge" style={{ fontVariantNumeric: 'tabular-nums' }}>{lastUpdate}</div>
                <span className="value-label">Connection status</span>
                <div className={`value-huge ${isConnected ? 'text-green' : 'text-gray'}`} style={{ fontSize: '28px' }}>{isConnected ? 'Online' : 'Offline'}</div>
              </div>
            </Card>

            <Card title="Raw Diagnostics View" className="span-4">
              <div className="controls-container">
                <SliderControl label="Temp" value={sensorData.temperature} max="50" isZero={sensorData.temperature === 0 || sensorData.temperature === '--'} />
                <SliderControl label="Humidity" value={sensorData.humidity} max="100" isZero={sensorData.humidity === 0 || sensorData.humidity === '--'} />
              </div>
            </Card>
          </>
        )}

        {activeTab === 'Logs' && (
          <>
            <Card title="Recent Activity" className="span-4">
              <div className="log-list">
                <div className="log-item">[{new Date().toLocaleTimeString()}] Connected to API endpoint.</div>
                <div className="log-item">[{new Date().toLocaleTimeString()}] Latest sensor payload received.</div>
                <div className="log-item">[{new Date().toLocaleTimeString()}] Motion sensor checked.</div>
                <div className="log-item">[{new Date().toLocaleTimeString()}] System health nominal.</div>
              </div>
            </Card>
            <Card title="Event Timeline" className="span-2">
              <div className="timeline-item"><strong>Gas</strong> trending stable at {sensorData.gas}</div>
              <div className="timeline-item"><strong>Temperature</strong> is {sensorData.temperature}°C</div>
              <div className="timeline-item"><strong>Distance</strong> currently {sensorData.distance} cm</div>
            </Card>
          </>
        )}

        {activeTab === 'Settings' && (
          <>
            <Card title="Theme & Preferences" className="span-4">
              <div className="settings-grid">
                <div className="setting-card">
                  <h4>Theme mode</h4>
                  <p>Switch between a deep dashboard mode and a brutal light design.</p>
                  <button className="sensor-evaluate-btn" onClick={toggleTheme}>{theme === 'dark' ? 'Activate BRUTAL LIGHT' : 'Activate DARK MODE'}</button>
                </div>
                <div className="setting-card">
                  <h4>Data refresh</h4>
                  <p>Polling every 2 seconds for the latest sensor payload.</p>
                </div>
              </div>
            </Card>
            <Card title="System Info" className="span-2">
              <div className="setting-card small">
                <div>App mode: {theme === 'dark' ? 'Dark' : 'Light Brutal'}</div>
                <div>Active tab: {activeTab}</div>
                <div>Connected: {isConnected ? 'Yes' : 'No'}</div>
              </div>
            </Card>
          </>
        )}

      </div>
    </div>
  );
}

function Card({ title, children, className = '', dropdown = false }) {
  return (
    <div className={`card ${className}`}>
      <div className="card-header">
        <h3>{title} {dropdown && <span className="dropdown-arrow">▾</span>}</h3>
        <div className="card-actions">
          <span>⚙</span>
        </div>
      </div>
      <div className="card-content">
        {children}
      </div>
    </div>
  );
}

function SliderControl({ label, value, max, isZero }) {
  const numValue = Number(value);
  const percent = isNaN(numValue) ? 0 : Math.min((numValue / Number(max)) * 100, 100);
  
  return (
    <div className="slider-wrapper">
      <span className="slider-label">{label}</span>
      <div className="slider-track-container">
        <span className="slider-max">{max}</span>
        <div className="slider-track">
           <div className="slider-fill" style={{ height: isZero ? '0%' : `${percent}%`, transition: 'height 0.3s' }}></div>
           <div className={`slider-thumb ${isZero ? 'zero' : ''}`} style={{ bottom: isZero ? '0%' : `${percent}%`, transition: 'bottom 0.3s' }}></div>
           {!isZero && <span className="slider-current-value" style={{ bottom: `${percent}%`, transition: 'bottom 0.3s', fontVariantNumeric: 'tabular-nums' }}>{value}</span>}
        </div>
        <span className="slider-min">0</span>
      </div>
    </div>
  );
}

export default App;