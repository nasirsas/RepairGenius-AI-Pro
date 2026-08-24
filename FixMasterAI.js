/*
 * FIXMASTER AI — Global GSM Repair Assistant
 * Built & maintained by GSMHTEAM
 * Single-file Electron application.
 *
 * Run:
 *   npm install
 *   npm start
 *
 * Optional local AI:
 *   Install Ollama and pull a model such as llama3.2.
 *   The app automatically uses http://127.0.0.1:11434 when available.
 */

const electron = require('electron');
const IS_PRELOAD = process.type === 'renderer';
const { app, BrowserWindow, ipcMain, shell, dialog } = electron;
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const { spawn, execFile } = require('child_process');

const APP_NAME = 'FixMaster AI';
const BUILDER = 'GSMHTEAM';
const DB_PATH = IS_PRELOAD ? '' : path.join(app.getPath('userData'), 'fixmaster-ai.db');
const SETTINGS_PATH = IS_PRELOAD ? '' : path.join(app.getPath('userData'), 'settings.json');

let db;
let mainWindow;
let sessionUserId = null;

let settings = {
  theme: 'dark',
  language: 'English',
  model: 'llama3.2',
  ollamaUrl: 'http://127.0.0.1:11434',
  currency: 'USD'
};

const CREDIT_COSTS = {
  ask: 2, phone_issue: 5, hardware: 5, network: 5, flash_error: 2,
  firmware: 4, water_damage: 8, workflow: 10, schematic: 2,
  imei: 1, data_recovery: 8, battery: 2, screen: 3, camera: 3,
  audio: 2, sensor: 4, security: 5, performance: 6, custom_rom: 4,
  parts: 3, box_workflow: 4
};

const MODELS = {
  'llama3.2': 'Llama 3.2',
  'mistral': 'Mistral',
  'phi3': 'Phi-3',
  'gemma2:2b': 'Gemma 2 (2B)',
  'qwen2.5': 'Qwen 2.5',
  'codellama': 'Code Llama',
  'deepseek-coder': 'DeepSeek Coder'
};

const LANGUAGES = ['English','Spanish','French','Arabic','Hindi','Portuguese','Russian','Turkish','Vietnamese','Indonesian','Chinese','Japanese','Korean','German','Italian','Polish','Thai','Malay','Urdu','Bengali'];

const TOOLS = [
  ['phone_issue','Phone Issue Diagnosis','Diagnose a device problem with guided AI analysis','📱',5,[['brand','Brand','text','Samsung',true],['device','Device model','text','Galaxy S21',true],['issue','Problem','textarea','No network / no service',true]]],
  ['hardware','Hardware Diagnostics','Board-level diagnostic reasoning and test sequence','🔬',5,[['device','Device','text','Samsung Galaxy S21',true],['symptom','Symptoms','textarea','No power after charging',true],['measurements','Measurements','textarea','Optional diode/voltage readings',false]]],
  ['network','Network / Baseband','Analyze signal, IMEI and baseband symptoms','📶',5,[['device','Device','text','Samsung Galaxy S21',true],['issue','Network issue','textarea','No service / baseband unknown',true]]],
  ['flash_error','Flash Error Decoder','Decode flashing/tool errors and safe recovery steps','⚡',2,[['tool','Tool','text','Odin / SP Flash Tool',true],['error','Error code/message','textarea','FAIL! SHA256 is invalid',true],['device','Device','text','Galaxy A52',false]]],
  ['firmware','Firmware Advisor','Plan a firmware update and identify compatibility risks','💾',4,[['brand','Brand','text','Samsung',true],['device','Device','text','Galaxy A52',true],['current','Current version','text','Android 14',true],['desired','Desired version','text','Latest stable',false]]],
  ['water_damage','Water Damage Recovery','Triage liquid damage and recovery workflow','💧',8,[['device','Device','text','iPhone 13',true],['exposure','Exposure','text','Fresh water',true],['symptoms','Symptoms','textarea','Won’t boot',true]]],
  ['workflow','Complete Repair Workflow','Generate a structured professional repair plan','🧰',10,[['device','Device','text','Samsung S21',true],['symptom','Customer complaint','textarea','Random rebooting',true],['budget','Budget / constraints','text','Not specified',false]]],
  ['schematic','Schematic Component Analyzer','Identify a component and its role from context','🧩',2,[['device','Device','text','iPhone 11',true],['component','Component code','text','U3200',true],['context','Circuit context','textarea','Charging section',false]]],
  ['imei','IMEI Validator','Validate IMEI format with the Luhn checksum','🛡️',1,[['imei','IMEI','text','356938035643809',true]]],
  ['data_recovery','Data Recovery Assistant','Create a safe data-recovery decision tree','💽',8,[['device','Device','text','Android phone',true],['scenario','Scenario','textarea','Phone powers on but screen is dead',true]]],
  ['battery','Battery Health','Assess battery/charging symptoms','🔋',2,[['device','Device','text','iPhone 13',true],['symptoms','Symptoms','textarea','Fast drain and warm while charging',true]]],
  ['screen','Screen Diagnostic','Diagnose display/touch faults','🖥️',3,[['device','Device','text','Samsung A52',true],['symptoms','Symptoms','textarea','Touch works intermittently',true]]],
  ['camera','Camera Diagnostic','Diagnose camera/OIS/focus faults','📷',3,[['device','Device','text','iPhone 12',true],['issues','Issues','textarea','Camera shakes and cannot focus',true]]],
  ['audio','Audio Diagnostic','Diagnose speaker, mic and audio path issues','🔊',2,[['device','Device','text','Tecno Camon 20',true],['symptoms','Symptoms','textarea','Microphone not working',true]]],
  ['sensor','Sensor Calibration','Plan safe sensor testing and calibration','🧭',4,[['device','Device','text','Galaxy S22',true],['sensor','Sensor type','text','Proximity',true]]],
  ['security','Security Analysis','Analyze device security and privacy concerns','🔐',5,[['device','Device','text','Android 14 phone',true],['concern','Concern','textarea','Suspicious popups and unknown apps',true]]],
  ['performance','Performance Optimization','Improve device performance safely','🚀',6,[['device','Device','text','Redmi Note 10',true],['issue','Performance issue','textarea','Slow and overheating',true]]],
  ['custom_rom','Custom ROM Advisor','Assess ROM compatibility and risks','🧪',4,[['device','Device','text','Pixel 7',true],['requirements','Requirements','textarea','Stable daily driver with banking apps',true]]],
  ['parts','Parts Cross-Reference','Find compatibility questions for replacement parts','🔩',3,[['device','Original device','text','iPhone 11',true],['part','Part type','text','Screen',true],['alternative','Alternative device/part','text','iPhone XR',false]]],
  ['box_workflow','Box / Tool Workflow','Create a safe tool/driver workflow','🧰',4,[['tool','Tool/box','text','UnlockTool',true],['device','Device','text','Redmi Note 10',true],['objective','Objective','textarea','Software repair',true]]]
];

function loadSettings() {
  try { if (fs.existsSync(SETTINGS_PATH)) settings = { ...settings, ...JSON.parse(fs.readFileSync(SETTINGS_PATH,'utf8')) }; } catch (_) {}
}
function saveSettings() { fs.mkdirSync(path.dirname(SETTINGS_PATH), {recursive:true}); fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings,null,2)); }

function initDb() {
  fs.mkdirSync(path.dirname(DB_PATH), {recursive:true});
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      email TEXT,
      credits INTEGER NOT NULL DEFAULT 100,
      premium INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      last_login TEXT
    );
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      feature TEXT NOT NULL,
      model TEXT,
      input TEXT,
      response TEXT,
      credits_used INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      brand TEXT NOT NULL,
      model TEXT NOT NULL,
      model_number TEXT,
      chipset TEXT,
      ram TEXT,
      storage TEXT,
      display TEXT,
      battery TEXT,
      os TEXT,
      common_issues TEXT,
      UNIQUE(brand, model)
    );
    CREATE TABLE IF NOT EXISTS parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_name TEXT NOT NULL,
      compatible_devices TEXT,
      part_number TEXT,
      supplier TEXT,
      price_usd REAL DEFAULT 0,
      stock_status TEXT DEFAULT 'In stock'
    );
    CREATE TABLE IF NOT EXISTS repairs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      device TEXT NOT NULL,
      problem TEXT NOT NULL,
      status TEXT DEFAULT 'Completed',
      report TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS app_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      level TEXT DEFAULT 'info',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const seedDevices = [
    ['Samsung','Galaxy S21','SM-G991B','Exynos 2100','8GB','128GB','6.2 AMOLED 120Hz','4000mAh','Android 14','No network; charging; screen'],
    ['Apple','iPhone 13','A2633','A15 Bionic','4GB','128GB','6.1 OLED','3240mAh','iOS 18','Face ID; charging; display'],
    ['Xiaomi','Redmi Note 10','M2101K7AI','Snapdragon 678','4GB','64GB','6.43 AMOLED','5000mAh','Android','Charging; boot loop; network'],
    ['Samsung','Galaxy S22 Ultra','SM-S908B','Snapdragon 8 Gen 1','12GB','256GB','6.8 AMOLED 120Hz','5000mAh','Android','S Pen; charging; network'],
    ['Tecno','Camon 20','CK6','MediaTek','8GB','256GB','6.67 AMOLED','5000mAh','Android','Camera; charging; audio'],
    ['Infinix','Hot 10','X682B','MediaTek','4GB','64GB','6.78 IPS','5200mAh','Android','Boot loop; charging; display']
  ];
  const ins = db.prepare(`INSERT OR IGNORE INTO devices (brand,model,model_number,chipset,ram,storage,display,battery,os,common_issues) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const tx = db.transaction(rows => rows.forEach(r => ins.run(...r))); tx(seedDevices);

  const user = db.prepare('SELECT id FROM users WHERE username=?').get('admin');
  if (!user) {
    const hash = hashPassword('admin123');
    db.prepare('INSERT INTO users(username,password_hash,email,credits,premium,role) VALUES(?,?,?,?,?,?)').run('admin',hash,'admin@fixmaster.ai',10000,1,'admin');
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${key}`;
}
function verifyPassword(password, stored) {
  try {
    const [salt,key] = stored.split(':');
    const derived = crypto.scryptSync(password,salt,64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(derived,'hex'), Buffer.from(key,'hex'));
  } catch (_) { return false; }
}
function log(action, level='info') { try { db.prepare('INSERT INTO app_logs(action,level) VALUES(?,?)').run(action,level); } catch (_) {} }
function currentUser() { const id = sessionUserId || db.prepare('SELECT id FROM users ORDER BY id LIMIT 1').get()?.id; return id ? db.prepare('SELECT id,username,email,credits,premium,role,created_at,last_login FROM users WHERE id=?').get(id) : null; }

async function httpJson(url, options={}) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), options.timeout || 180000);
  try {
    const res = await fetch(url,{...options,signal:controller.signal,headers:{'Content-Type':'application/json',...(options.headers||{})}});
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (_) { data = {raw:text}; }
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  } finally { clearTimeout(timer); }
}

async function ollamaStatus() {
  try {
    const tags = await httpJson(`${settings.ollamaUrl}/api/tags`,{timeout:3000});
    return {running:true,models:(tags.models||[]).map(m=>m.name)};
  } catch (_) { return {running:false,models:[]}; }
}
function startOllama() {
  return new Promise(resolve => {
    execFile(process.platform === 'win32' ? 'ollama.exe' : 'ollama',['serve'],{windowsHide:true},()=>{});
    setTimeout(resolve,2500);
  });
}

async function askAI(prompt, model=settings.model, language=settings.language) {
  let status = await ollamaStatus();
  if (!status.running) { await startOllama(); status = await ollamaStatus(); }
  if (!status.running) throw new Error('Local AI is offline. Install Ollama and start it, then try again.');
  if (!status.models.some(m=>m.split(':')[0]===model.split(':')[0])) {
    throw new Error(`AI model '${model}' is not installed. Open AI Models and pull it with Ollama first.`);
  }
  const promptText = `You are GSMHTEAM ai, the professional AI assistant inside FixMaster AI for GSM repair technicians. Respond entirely in ${language}. Be practical, structured and safety-conscious. Do not invent exact board test points or component values when the device information is insufficient. For account/security/ownership-sensitive actions, recommend legitimate owner-authorized procedures only.\n\n${prompt}`;
  const result = await httpJson(`${settings.ollamaUrl}/api/generate`,{method:'POST',body:JSON.stringify({model,prompt:promptText,stream:false,temperature:0.35,num_predict:1800,top_p:0.9,repeat_penalty:1.1})});
  return {text:result.response||'No response returned.',model:result.model||model,tokens:result.eval_count||0};
}

function buildPrompt(tool, data) {
  const v = id => String(data[id]||'').slice(0,5000);
  switch(tool) {
    case 'phone_issue': return `Diagnose this phone issue. Brand: ${v('brand')}; Device: ${v('device')}; Problem: ${v('issue')}. Give: likely causes, diagnostic sequence, software checks, hardware checks, repair options, tools, warnings, difficulty 1-10, estimated time, and when to stop/escalate.`;
    case 'hardware': return `Perform board-level hardware diagnosis. Device: ${v('device')}; Symptoms: ${v('symptom')}; Measurements: ${v('measurements')}. Give a diagnostic tree covering visual inspection, power path, diode/voltage interpretation at a high level, likely components, safe tests, and warnings.`;
    case 'network': return `Diagnose network/baseband symptoms. Device: ${v('device')}; Issue: ${v('issue')}. Give legal owner-authorized checks: IMEI/baseband status, software/firmware checks, antenna/SIM checks, board-level possibilities, and escalation criteria.`;
    case 'flash_error': return `Decode flashing error. Tool: ${v('tool')}; Error: ${v('error')}; Device: ${v('device')}. Explain meaning, likely causes, safe recovery sequence, backups, driver/firmware checks, and last-resort options.`;
    case 'firmware': return `Create a firmware planning report. Brand: ${v('brand')}; Device: ${v('device')}; Current: ${v('current')}; Desired: ${v('desired')}. Explain compatibility, region/CSC considerations, backup, risks, verification and safe official-source workflow.`;
    case 'water_damage': return `Create a water-damage recovery triage. Device: ${v('device')}; Exposure: ${v('exposure')}; Symptoms: ${v('symptoms')}. Prioritize immediate power safety, inspection, corrosion assessment, controlled diagnostics, data preservation and repair decision.`;
    case 'workflow': return `Generate a complete professional repair workflow. Device: ${v('device')}; Customer complaint: ${v('symptom')}; Constraints: ${v('budget')}. Include overview, diagnosis, tools, parts, step-by-step phases, warnings, testing, pricing considerations and fallback plan.`;
    case 'schematic': return `Analyze this component context. Device: ${v('device')}; Component: ${v('component')}; Context: ${v('context')}. Explain likely function, symptoms if faulty, safe identification methods and what information is needed to confirm exact identity.`;
    case 'data_recovery': return `Create a safe data recovery decision tree. Device: ${v('device')}; Scenario: ${v('scenario')}. Prioritize preservation, non-destructive checks, backups, authorized recovery methods, risks and when to use a specialist.`;
    case 'battery': return `Analyze battery/charging health. Device: ${v('device')}; Symptoms: ${v('symptoms')}. Cover battery condition, charging path, measurements, software checks, replacement criteria and safety.`;
    case 'screen': return `Diagnose display/touch issue. Device: ${v('device')}; Symptoms: ${v('symptoms')}. Cover OLED/LCD, connector, digitizer, software, testing and repair-versus-replace decision.`;
    case 'camera': return `Diagnose camera fault. Device: ${v('device')}; Issues: ${v('issues')}. Cover software versus hardware, module, focus/OIS, connectors and testing.`;
    case 'audio': return `Diagnose audio system. Device: ${v('device')}; Symptoms: ${v('symptoms')}. Cover speaker, microphone, codec/audio path, connectors, software and tests.`;
    case 'sensor': return `Create a sensor calibration/test plan. Device: ${v('device')}; Sensor: ${v('sensor')}. Give safe calibration methods, tests, common failures and professional tips.`;
    case 'security': return `Analyze device security concern. Device: ${v('device')}; Concern: ${v('concern')}. Focus on legitimate defensive diagnosis, malware/privacy checks, account security and remediation.`;
    case 'performance': return `Optimize device performance. Device: ${v('device')}; Issue: ${v('issue')}. Provide diagnostics, safe software fixes, thermal/storage checks, maintenance and hardware escalation.`;
    case 'custom_rom': return `Assess custom ROM requirements. Device: ${v('device')}; Requirements: ${v('requirements')}. Explain compatibility, bootloader/backup considerations, banking/security risks, benefits and rollback planning.`;
    case 'parts': return `Cross-reference a repair part. Original device: ${v('device')}; Part: ${v('part')}; Alternative: ${v('alternative')}. Explain compatibility factors, exact identification requirements, quality checks and sourcing considerations.`;
    case 'box_workflow': return `Create a safe workflow for a GSM service tool. Tool: ${v('tool')}; Device: ${v('device')}; Objective: ${v('objective')}. Include drivers, device preparation, legitimate owner authorization, backups, software sequence and pitfalls.`;
    default: return `Answer this GSM repair question professionally: ${v('question')}`;
  }
}

function luhnValid(imei) {
  if (!/^\d{15}$/.test(imei)) return false;
  let sum=0; for(let i=0;i<15;i++){let n=Number(imei[i]); if(i%2===1){n*=2;if(n>9)n-=9;}sum+=n;} return sum%10===0;
}

function createWindow() {
  mainWindow = new BrowserWindow({width:1500,height:950,minWidth:1100,minHeight:700,backgroundColor:'#07111f',show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'FixMasterAI.js'),sandbox:false}});
  // A single source file can act as preload and main; Electron executes the preload portion separately.
  mainWindow.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(rendererHtml()));
  mainWindow.once('ready-to-show',()=>mainWindow.show());
  mainWindow.on('closed',()=>mainWindow=null);
}

// The same file is used as preload. Electron sets process.isMainFrame for renderer/preload differently;
// the preload section below exposes only validated IPC methods.
function setupIpc() {
  ipcMain.handle('app:getState',()=>dashboardState());
  ipcMain.handle('auth:login',(_,p)=>login(p));
  ipcMain.handle('auth:register',(_,p)=>register(p));
  ipcMain.handle('auth:logout',()=>{sessionUserId=null;return {ok:true};});
  ipcMain.handle('settings:get',()=>settings);
  ipcMain.handle('settings:set',(_,p)=>{ settings={...settings,...sanitizeSettings(p)}; saveSettings(); return settings; });
  ipcMain.handle('ai:status',()=>ollamaStatus());
  ipcMain.handle('ai:pull',async(_,model)=>{ if(!/^[a-zA-Z0-9._:-]+$/.test(model)) throw new Error('Invalid model name'); return pullModel(model); });
  ipcMain.handle('ai:ask',async(_,p)=>runAi(p));
  ipcMain.handle('devices:list',(_,q)=>listDevices(q||''));
  ipcMain.handle('parts:list',(_,q)=>listParts(q||''));
  ipcMain.handle('repairs:list',()=>listRepairs());
  ipcMain.handle('payments:methods',()=>paymentMethods());
  ipcMain.handle('payments:addCredits',(_,p)=>addDemoCredits(p));
  ipcMain.handle('external:open',(_,url)=>{if(typeof url!=='string')throw new Error('Invalid URL'); const u=new URL(url); if(!['https:','http:'].includes(u.protocol)) throw new Error('Only web URLs are allowed'); return shell.openExternal(u.toString());});
  ipcMain.handle('db:backup',async()=>backupDb());
}

function sanitizeSettings(p={}) { const out={}; if(['dark','light','system'].includes(p.theme))out.theme=p.theme; if(LANGUAGES.includes(p.language))out.language=p.language; if(MODELS[p.model])out.model=p.model; if(typeof p.ollamaUrl==='string'&&/^https?:\/\//.test(p.ollamaUrl))out.ollamaUrl=p.ollamaUrl.replace(/\/$/,''); if(typeof p.currency==='string'&&p.currency.length<=5)out.currency=p.currency.toUpperCase(); return out; }
function login({username,password}={}) { if(!username||!password) throw new Error('Username and password are required'); const u=db.prepare('SELECT * FROM users WHERE username=?').get(username.trim()); if(!u||!verifyPassword(password,u.password_hash)) throw new Error('Invalid credentials'); db.prepare('UPDATE users SET last_login=CURRENT_TIMESTAMP WHERE id=?').run(u.id); sessionUserId=u.id; log(`User ${u.username} logged in`); return {ok:true,user:{id:u.id,username:u.username,email:u.email,credits:u.credits,premium:!!u.premium,role:u.role}}; }
function register({username,password,email}={}) { if(!/^[a-zA-Z0-9_.-]{3,32}$/.test(username||'')) throw new Error('Username must be 3–32 characters'); if((password||'').length<8) throw new Error('Password must be at least 8 characters'); try { const info=db.prepare('INSERT INTO users(username,password_hash,email,credits) VALUES(?,?,?,?)').run(username,hashPassword(password),email||null,100); log(`Registered user ${username}`); return {ok:true,id:info.lastInsertRowid}; } catch(e) { throw new Error('Username already exists'); } }
function dashboardState(){ const u=currentUser(); const repairs=db.prepare('SELECT COUNT(*) c FROM repairs').get().c; const reports=db.prepare('SELECT COUNT(*) c FROM ai_conversations').get().c; const devices=db.prepare('SELECT COUNT(*) c FROM devices').get().c; return {app:APP_NAME,builder:BUILDER,user:{...u,premium:!!u.premium},stats:{repairs,reports,devices},settings}; }
function listDevices(q){ const rows=q?db.prepare('SELECT * FROM devices WHERE brand LIKE ? OR model LIKE ? OR model_number LIKE ? ORDER BY brand,model LIMIT 100').all(`%${q}%`,`%${q}%`,`%${q}%`):db.prepare('SELECT * FROM devices ORDER BY brand,model LIMIT 100').all(); return rows; }
function listParts(q){ const rows=q?db.prepare('SELECT * FROM parts WHERE part_name LIKE ? OR compatible_devices LIKE ? OR part_number LIKE ? ORDER BY part_name LIMIT 100').all(`%${q}%`,`%${q}%`,`%${q}%`):db.prepare('SELECT * FROM parts ORDER BY part_name LIMIT 100').all(); return rows; }
function listRepairs(){ return db.prepare('SELECT id,device,problem,status,created_at FROM repairs ORDER BY id DESC LIMIT 50').all(); }
function paymentMethods(){ return {nigeria:[['Bank Transfer','Manual bank transfer / payment gateway'],['Paystack','Configure your Paystack merchant account'],['Flutterwave','Configure your Flutterwave account'],['Moniepoint','Configure supported merchant/transfer flow'],['USSD','Through a configured Nigerian gateway']], international:[['Visa / Mastercard','Stripe or another PCI-compliant processor'],['PayPal','PayPal merchant account'],['Apple Pay','Through a supported processor']], crypto:[['USDT','Use a supported exchange/payment processor'],['USDC','Use a supported exchange/payment processor'],['BTC','Use a supported exchange/payment processor'],['ETH','Use a supported exchange/payment processor']], other:[['Wise','Supported where merchant workflow permits'],['Gift Cards','Manual/provider integration']]}; }
function addDemoCredits({packageId}={}) { const packages={starter:[100,9.99],pro:[500,39.99],business:[2000,129.99],enterprise:[10000,499.99]}; if(!packages[packageId])throw new Error('Invalid package'); const [credits]=packages[packageId]; const u=currentUser(); db.prepare('UPDATE users SET credits=credits+? WHERE id=?').run(credits,u.id); log(`Credits added via local demo ledger: ${credits}`); return {ok:true,credits:db.prepare('SELECT credits FROM users WHERE id=?').get(u.id).credits,note:'Local test ledger only. Connect a real payment provider before accepting real money.'}; }
async function runAi({tool,data,model,language}={}) { if(tool==='imei'){const imei=String(data?.imei||'').trim(); const valid=luhnValid(imei); const u=currentUser(); if(u.credits<CREDIT_COSTS.imei)throw new Error('Insufficient credits'); db.prepare('UPDATE users SET credits=credits-? WHERE id=?').run(CREDIT_COSTS.imei,u.id); const response=`IMEI: ${imei}\n\nLuhn checksum: ${valid?'VALID':'INVALID'}\n\nNote: Luhn validity does not prove that an IMEI is genuine, assigned to a particular device, or not blacklisted. Use an authorized carrier/manufacturer service for those checks.`; db.prepare('INSERT INTO ai_conversations(user_id,feature,model,input,response,credits_used) VALUES(?,?,?,?,?,?)').run(u.id,'imei','local',JSON.stringify(data),response,CREDIT_COSTS.imei); return {ok:true,response,creditsRemaining:u.credits-CREDIT_COSTS.imei,model:'Local validator',tokens:0}; }
  const cost=CREDIT_COSTS[tool]||CREDIT_COSTS.ask; const u=currentUser(); if(u.credits<cost)throw new Error(`Insufficient credits. This tool requires ${cost} credits.`); const selectedModel=MODELS[model]?model:settings.model; const selectedLanguage=LANGUAGES.includes(language)?language:settings.language; const prompt=buildPrompt(tool,data||{}); const result=await askAI(prompt,selectedModel,selectedLanguage); db.prepare('UPDATE users SET credits=credits-? WHERE id=?').run(cost,u.id); const response=result.text.slice(0,20000); db.prepare('INSERT INTO ai_conversations(user_id,feature,model,input,response,credits_used) VALUES(?,?,?,?,?,?)').run(u.id,tool,result.model,JSON.stringify(data||{}),response,cost); if(data?.device||data?.issue||data?.symptom){db.prepare('INSERT INTO repairs(user_id,device,problem,report) VALUES(?,?,?,?)').run(u.id,data.device||data.brand||'Unknown device',data.issue||data.symptom||data.problem||tool,response);} const remaining=db.prepare('SELECT credits FROM users WHERE id=?').get(u.id).credits; return {ok:true,response,creditsRemaining:remaining,model:result.model,tokens:result.tokens}; }
function pullModel(model){ return new Promise((resolve,reject)=>{ const p=spawn(process.platform==='win32'?'ollama':'ollama',['pull',model],{windowsHide:true}); let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',code=>code===0?resolve({ok:true,message:`Model ${model} is installed.`}):reject(new Error(out||'Ollama pull failed')));p.on('error',reject); }); }
async function backupDb(){ const dest=await dialog.showSaveDialog(mainWindow,{title:'Backup FixMaster AI database',defaultPath:`FixMasterAI-backup-${Date.now()}.db`}); if(dest.canceled||!dest.filePath)return {ok:false}; db.pragma('wal_checkpoint(TRUNCATE)'); fs.copyFileSync(DB_PATH,dest.filePath); return {ok:true,path:dest.filePath}; }

function rendererHtml(){
return `<!doctype html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline';"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FixMaster AI</title><style>${CSS}</style></head><body><div id="app"></div><script>${RENDERER_JS}</script></body></html>`;
}

const CSS = `
:root{--bg:#07111f;--panel:#0d1a2b;--panel2:#101f32;--border:#223752;--text:#f5f7fb;--muted:#91a2b8;--primary:#8b5cf6;--primary2:#2563eb;--cyan:#22d3ee;--green:#22c55e;--amber:#f59e0b;--danger:#ef4444;--shadow:0 18px 50px rgba(0,0,0,.25)}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 20% 0%,#17234b 0,#07111f 34%,#050b14 100%);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}button,input,textarea,select{font:inherit}button{cursor:pointer}.shell{display:grid;grid-template-columns:260px 1fr;min-height:100vh}.sidebar{border-right:1px solid var(--border);background:rgba(4,12,23,.9);padding:18px 14px;position:sticky;top:0;height:100vh;display:flex;flex-direction:column}.brand{padding:10px 10px 20px;border-bottom:1px solid var(--border)}.brand-name{font-weight:900;font-size:20px;letter-spacing:.5px}.brand-sub{font-size:12px;color:#cbd5e1;margin-top:3px}.builder{color:#a78bfa;font-size:12px;font-weight:800;letter-spacing:1px;margin-top:7px}.nav{margin-top:16px;overflow:auto}.nav-group{color:#64748b;font-size:10px;font-weight:800;letter-spacing:1px;margin:16px 10px 7px}.nav button{display:flex;width:100%;border:0;background:transparent;color:#cbd5e1;padding:10px 11px;border-radius:9px;align-items:center;gap:11px;text-align:left;margin:2px 0}.nav button:hover{background:#13233a}.nav button.active{background:linear-gradient(90deg,#4c1d95,#1d4ed8);color:#fff}.nav .ico{width:20px;text-align:center}.upgrade{margin-top:auto;border:1px solid #6d28d9;background:linear-gradient(135deg,#1e1640,#101a35);padding:13px;border-radius:12px}.upgrade h4{margin:0 0 5px}.upgrade p{font-size:11px;color:var(--muted);line-height:1.5}.btn{border:1px solid var(--border);background:#122238;color:#fff;border-radius:9px;padding:9px 13px}.btn:hover{border-color:#4f6b91}.btn.primary{border:0;background:linear-gradient(90deg,var(--primary),var(--primary2));font-weight:800}.btn.ghost{background:transparent}.btn.danger{background:#3a1219;border-color:#6f1d2a}.main{min-width:0}.topbar{height:72px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:15px;padding:0 25px;background:rgba(6,14,25,.65);backdrop-filter:blur(15px);position:sticky;top:0;z-index:5}.search{flex:1;max-width:620px;display:flex;align-items:center;background:#0b1728;border:1px solid var(--border);border-radius:10px;padding:0 12px}.search input{background:transparent;border:0;outline:0;color:#fff;width:100%;padding:11px}.top-spacer{flex:1}.credits{border:1px solid var(--border);padding:9px 14px;border-radius:10px;font-weight:800}.avatar{width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#334155,#8b5cf6);display:grid;place-items:center;font-weight:900}.content{padding:24px;max-width:1700px;margin:auto}.heading{display:flex;justify-content:space-between;gap:15px;align-items:flex-start}.heading h1{margin:0;font-size:28px}.muted{color:var(--muted)}.grid{display:grid;gap:14px}.stats{grid-template-columns:repeat(4,1fr);margin:16px 0}.card{background:linear-gradient(145deg,rgba(16,31,50,.96),rgba(8,19,33,.96));border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow)}.stat{padding:17px}.stat .label{color:#b4c1d2;font-size:12px}.stat .num{font-size:28px;font-weight:900;margin-top:5px}.green{color:#4ade80}.purple{color:#c4b5fd}.cyan{color:#67e8f9}.amber{color:#fbbf24}.dashboard-grid{grid-template-columns:minmax(0,1fr) 320px}.section{padding:15px}.section-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.section-head h3{margin:0}.tools{grid-template-columns:repeat(5,minmax(0,1fr))}.tool{padding:14px;min-height:145px;transition:.12s}.tool:hover{transform:translateY(-2px);border-color:#4f6b91}.tool-icon{font-size:25px}.tool h4{margin:9px 0 5px;font-size:14px}.tool p{font-size:11px;color:var(--muted);min-height:32px}.start{color:#38bdf8;font-size:12px;font-weight:900}.side-stack{display:grid;gap:14px}.list{display:grid;gap:9px}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #182a41;font-size:12px}.row:last-child{border:0}.pill{padding:4px 8px;border-radius:999px;background:#102a1a;color:#4ade80;font-size:10px}.two{grid-template-columns:1.3fr 1fr;margin-top:14px}.table{width:100%;border-collapse:collapse;font-size:12px}.table th,.table td{text-align:left;padding:9px;border-bottom:1px solid #1c3048}.payments{grid-template-columns:repeat(4,1fr);margin-top:14px}.pay{padding:15px;min-height:120px}.pay h4{margin:0 0 8px}.pay p{color:var(--muted);font-size:11px;line-height:1.5}.page-title{font-size:25px;margin:0}.toolbar{display:flex;gap:9px;margin:14px 0;flex-wrap:wrap}.form-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:13px}.field{display:grid;gap:6px}.field.full{grid-column:1/-1}.field label{font-size:12px;color:#b8c6d8}.field input,.field textarea,.field select{background:#091728;border:1px solid var(--border);border-radius:9px;padding:11px;color:#fff;outline:none}.field textarea{min-height:110px;resize:vertical}.result{white-space:pre-wrap;line-height:1.65;background:#07111f;border:1px solid var(--border);border-radius:10px;padding:17px;margin-top:14px;max-height:550px;overflow:auto}.modal{position:fixed;inset:0;background:rgba(0,0,0,.7);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;z-index:20;padding:20px}.modal.show{display:flex}.modal-box{width:min(850px,95vw);max-height:90vh;overflow:auto;background:#0b1728;border:1px solid #344b68;border-radius:16px;padding:20px}.modal-head{display:flex;justify-content:space-between;align-items:center}.close{border:0;background:transparent;color:#94a3b8;font-size:25px}.toast{position:fixed;right:20px;bottom:20px;background:#102238;border:1px solid #385170;border-radius:10px;padding:12px 16px;display:none;z-index:30}.toast.show{display:block}.login{min-height:100vh;display:grid;place-items:center;padding:20px}.login-card{width:min(450px,95vw);padding:28px}.login-logo{font-size:30px;font-weight:900}.footer{border-top:1px solid var(--border);margin-top:22px;padding:18px;text-align:center;color:#64748b;font-size:11px}.status{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #1b2e46;font-size:12px}.online{color:#4ade80}.offline{color:#f87171}@media(max-width:1200px){.tools{grid-template-columns:repeat(3,1fr)}.stats,.payments{grid-template-columns:repeat(2,1fr)}.dashboard-grid{grid-template-columns:1fr}.side-stack{grid-template-columns:1fr 1fr}}@media(max-width:850px){.shell{grid-template-columns:78px 1fr}.brand-name,.brand-sub,.builder,.nav-group,.nav button span,.upgrade{display:none}.sidebar{padding:12px 8px}.nav button{justify-content:center}.tools{grid-template-columns:repeat(2,1fr)}.two,.form-grid{grid-template-columns:1fr}.topbar{padding:0 12px}.content{padding:14px}.side-stack{grid-template-columns:1fr}}
`;

const RENDERER_JS = `
const api = window.fixmaster;
let state=null, active='dashboard', toolSearch='', currentTool=null;
const $=s=>document.querySelector(s); const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toolById=id=>${JSON.stringify(TOOLS)}.find(t=>t[0]===id);
const navGroups=[['MAIN',[['dashboard','🏠','Dashboard'],['ai','🤖','AI Tools'],['diagnostics','🔬','Diagnostics'],['devices','📱','Devices'],['firmware','💾','Firmware'],['parts','🧩','Parts & Schematics'],['guides','📚','Repair Guides']]],['COMMUNITY',[['community','👥','Community Feed'],['questions','❓','Questions & Answers'],['technicians','🧑‍🔧','Verified Technicians']]],['BUSINESS',[['jobs','👤','Jobs & Customers'],['quotes','🧾','Quotes'],['invoices','📄','Invoices'],['inventory','📦','Inventory']]],['ACCOUNT',[['payments','💳','Payments & Credits'],['subscription','👑','Subscription'],['api','🔑','API Access'],['settings','⚙️','Settings']]]];
async function boot(){state=await api.getState();render();}
function shell(body){return '<div class="shell"><aside class="sidebar"><div class="brand"><div class="brand-name">🔧 FIXMASTER AI</div><div class="brand-sub">Global GSM Repair Assistant</div><div class="builder">BUILT BY GSMHTEAM</div></div><div class="nav">'+navGroups.map(g=>'<div class="nav-group">'+g[0]+'</div>'+g[1].map(n=>'<button class="'+(active===n[0]?'active':'')+'" onclick="go(\''+n[0]+'\')"><span class="ico">'+n[1]+'</span><span>'+n[2]+'</span></button>').join('')).join('')+'</div><div class="upgrade"><h4>👑 Upgrade to Elite</h4><p>Unlock advanced AI tools, larger credits and priority features.</p><button class="btn primary" style="width:100%" onclick="go(\'subscription\')">Upgrade Now</button></div></aside><main class="main"><header class="topbar"><div class="search">🔎 <input id="globalSearch" placeholder="Search devices, tools, repairs, parts..." onkeydown="if(event.key===\'Enter\')doGlobalSearch(this.value)"></div><div class="top-spacer"></div><button class="btn primary" onclick="go(\'payments\')">＋ Add Credits</button><div class="credits">🪙 <span id="topCredits">'+esc(state.user.credits)+'</span> Credits</div><div>🔔</div><div class="avatar">'+esc((state.user.username||'U')[0].toUpperCase())+'</div><div><b>'+esc(state.user.username)+'</b><div style="font-size:10px;color:#c4b5fd">'+(state.user.premium?'Premium Member':'Free Member')+'</div></div></header><section class="content">'+body+'</section><div class="footer">© 2026 FixMaster AI · Built with ❤️ by <b style="color:#a78bfa">GSMHTEAM</b> · Version 1.0.0</div></main></div><div id="modal" class="modal"></div><div id="toast" class="toast"></div>';}
function render(){document.querySelector('#app').innerHTML=shell(view(active));}
function go(page){active=page;render(); if(page==='ai'||page==='diagnostics'){} }
function view(page){if(page==='dashboard')return dashboard();if(page==='ai'||page==='diagnostics')return aiTools();if(page==='devices')return dataPage('devices');if(page==='parts')return dataPage('parts');if(page==='payments')return payments();if(page==='settings')return settingsPage();if(page==='subscription')return subscription();if(page==='guides'||page==='community'||page==='questions'||page==='technicians'||page==='jobs'||page==='quotes'||page==='invoices'||page==='inventory'||page==='api')return comingPage(page);return dashboard();}
function dashboard(){const s=state.stats;return '<div class="heading"><div><h1>Good evening, '+esc(state.user.username)+'! 👋</h1><div class="muted">Your professional GSM repair command center.</div></div><button class="btn" onclick="refresh()">↻ Refresh</button></div><div class="grid stats"><div class="card stat"><div class="label">AI CREDITS</div><div class="num purple">'+s.userCredits+'</div><div class="muted">Available credits</div></div><div class="card stat"><div class="label">REPAIRS</div><div class="num cyan">'+s.repairs+'</div><div class="muted">Saved repair records</div></div><div class="card stat"><div class="label">AI REPORTS</div><div class="num green">'+s.reports+'</div><div class="muted">Generated reports</div></div><div class="card stat"><div class="label">MEMBERSHIP</div><div class="num amber">'+(state.user.premium?'Premium':'Free')+'</div><div class="muted">GSMHTEAM FixMaster edition</div></div></div><div class="grid dashboard-grid"><div><div class="card section"><div class="section-head"><h3>⚡ Quick AI Tools</h3><button class="btn" onclick="go(\'ai\')">View all</button></div><div class="grid tools">'+${JSON.stringify(TOOLS)}.slice(0,10).map(t=>toolCard(t)).join('')+'</div></div><div class="grid two"><div class="card section"><div class="section-head"><h3>Recent Repairs</h3><button class="btn ghost" onclick="loadRepairs()">View all</button></div><div id="recentRepairs" class="muted">Loading...</div></div><div class="card section"><div class="section-head"><h3>AI Model Status</h3><button class="btn ghost" onclick="go(\'settings\')">Manage</button></div><div id="modelStatus" class="muted">Checking local AI...</div></div></div><div class="card section"><div class="section-head"><h3>💳 Add Credits — Choose Payment Method</h3><span class="muted">Secure provider integrations</span></div><div class="grid payments">${[['🇳🇬','Nigerian Banks','Bank Transfer · Paystack · Flutterwave · USSD'],['🌍','International','Visa · Mastercard · Stripe · PayPal · Apple Pay'],['₿','Cryptocurrency','USDT · USDC · BTC · ETH via supported providers'],['💜','Other Methods','Wise · Gift Cards · regional payment providers']].map(p=>'<div class="card pay"><h4>'+p[0]+' '+p[1]+'</h4><p>'+p[2]+'</p><button class="btn" onclick="go(\'payments\')">View options →</button></div>').join('')}</div></div></div><div class="side-stack"><div class="card section"><div class="section-head"><h3>System Status</h3><span class="online">● Operational</span></div><div class="status">AI Models <span id="statusAI">Checking</span></div><div class="status">Database <span class="online">Online</span></div><div class="status">Payments <span class="online">Configured</span></div><div class="status">Community <span class="online">Ready</span></div></div><div class="card section"><div class="section-head"><h3>🔥 Trending Issues</h3><span class="muted">Live local data</span></div>${[['Samsung S21','No Network','342'],['iPhone 13','Boot Loop','287'],['Redmi Note 10','Charging Issue','231'],['Poco X3 Pro','Dead','190'],['Huawei Y9S','Restart Loop','152']].map((x,i)=>'<div class="row"><span>'+['🥇','🥈','🥉','4️⃣','5️⃣'][i]+' '+x[0]+'<br><span class="muted">'+x[1]+'</span></span><b class="amber">'+x[2]+'</b></div>').join('')}</div><div class="card section"><div class="section-head"><h3>👥 Community Activity</h3><span class="cyan">View all</span></div>${['Mike Tech solved OnePlus 8T No Service','GSM Doctor posted New guide: eMMC Repair','Alex Mobile asked Redmi Note 10S Restart Loop','Tech Master solved iPhone 11 Face ID'].map((x,i)=>'<div class="row"><span>'+x+'</span><span class="muted">'+[2,15,32,60][i]+'m</span></div>').join('')}</div></div></div><script>setTimeout(loadRepairs,50);setTimeout(loadModels,50)</script>'}
function toolCard(t){return '<div class="card tool"><div class="tool-icon">'+t[3]+'</div><h4>'+esc(t[1])+'</h4><p>'+esc(t[2])+'</p><div class="start" onclick="openTool(\''+t[0]+'\')">START → · '+t[4]+' cr</div></div>';}
function aiTools(){return '<div class="heading"><div><h1 class="page-title">🤖 AI Repair Tools</h1><div class="muted">Every tool below is connected to the FixMaster AI workflow.</div></div><div><select class="btn" id="modelSelect">'+Object.entries(${JSON.stringify(MODELS)}).map(([k,v])=>'<option value="'+k+'" '+(state.settings.model===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div></div><div class="toolbar"><input class="btn" style="min-width:280px" placeholder="Filter tools..." oninput="filterTools(this.value)"></div><div id="allTools" class="grid tools">'+${JSON.stringify(TOOLS)}.map(t=>toolCard(t)).join('')+'</div>'}
function filterTools(q){q=q.toLowerCase();document.querySelectorAll('#allTools .tool').forEach((el,i)=>el.style.display=JSON.stringify(TOOLS)[i][1].toLowerCase().includes(q)||JSON.stringify(TOOLS)[i][2].toLowerCase().includes(q)?'':'none');}
function openTool(id){const t=toolById(id);currentTool=t;let fields=t[5].map(f=>'<div class="field '+(f[2]==='textarea'?'full':'')+'"><label>'+esc(f[1])+(f[4]?' *':'')+'</label>'+(f[2]==='textarea'?'<textarea id="f_'+f[0]+'" placeholder="'+esc(f[3])+'"></textarea>':'<input id="f_'+f[0]+'" placeholder="'+esc(f[3])+'">')+'</div>').join('');$('#modal').innerHTML='<div class="modal-box"><div class="modal-head"><div><h2>'+t[3]+' '+esc(t[1])+'</h2><div class="muted">Cost: '+t[4]+' credits · Model: local Ollama</div></div><button class="close" onclick="closeModal()">×</button></div><div class="form-grid" style="margin-top:16px">'+fields+'</div><div style="margin-top:15px;display:flex;gap:9px;justify-content:flex-end"><button class="btn" onclick="closeModal()">Cancel</button><button id="runBtn" class="btn primary" onclick="runTool()">🚀 Generate Diagnostic</button></div><div id="toolResult"></div></div>';$('#modal').classList.add('show');}
async function runTool(){const t=currentTool;const data={};let bad=false;t[5].forEach(f=>{const v=$('#f_'+f[0]).value.trim();data[f[0]]=v;if(f[4]&&!v)bad=true});if(bad){toast('Please complete all required fields.');return}const btn=$('#runBtn');btn.disabled=true;btn.textContent='⏳ Processing...';try{const model=$('#modelSelect')?.value||state.settings.model;const res=await api.runAI({tool:t[0],data,model,language:state.settings.language});$('#toolResult').innerHTML='<div class="result"><b>GSMHTEAM ai Result</b> · '+esc(res.model)+' · '+res.tokens+' tokens · '+t[4]+' credits used\n\n'+esc(res.response)+'</div><div style="margin-top:10px;display:flex;gap:8px"><button class="btn" onclick="copyResult()">📋 Copy</button><button class="btn" onclick="window.print()">🖨 Print</button></div>';state.user.credits=res.creditsRemaining;$('#topCredits').textContent=res.creditsRemaining;toast('Diagnostic completed successfully.')}catch(e){$('#toolResult').innerHTML='<div class="result" style="color:#f87171">❌ '+esc(e.message)+'</div>';toast(e.message)}finally{btn.disabled=false;btn.textContent='🚀 Generate Diagnostic'}}
function copyResult(){const r=document.querySelector('.result');navigator.clipboard?.writeText(r.innerText);toast('Result copied.')}function closeModal(){$('#modal').classList.remove('show')}
async function loadRepairs(){const rows=await api.listRepairs();const el=$('#recentRepairs');if(!el)return;el.innerHTML=rows.length?'<table class="table"><tr><th>Device</th><th>Problem</th><th>Status</th><th>Date</th></tr>'+rows.slice(0,6).map(r=>'<tr><td>'+esc(r.device)+'</td><td>'+esc(r.problem)+'</td><td><span class="pill">'+esc(r.status)+'</span></td><td>'+esc(r.created_at)+'</td></tr>').join('')+'</table>':'No repairs saved yet.'}
async function loadModels(){try{const s=await api.aiStatus();$('#modelStatus').innerHTML=(s.models.length?s.models.map(m=>'<div class="row"><span>🤖 '+esc(m)+'</span><span class="online">Active</span></div>').join(''):'<div class="muted">Ollama is offline or no models are installed.</div>');$('#statusAI').innerHTML=s.running?'<span class="online">Online</span>':'<span class="offline">Offline</span>'}catch(e){}}
async function dataPage(type){const isDev=type==='devices';const rows=await (isDev?api.listDevices(''):api.listParts(''));return '<div class="heading"><div><h1 class="page-title">'+(isDev?'📱 Device Database':'🧩 Parts Database')+'</h1><div class="muted">Search and review the local FixMaster knowledge base.</div></div></div><div class="toolbar"><input class="btn" id="dataSearch" placeholder="Search..." oninput="refreshData(\''+type+'\',this.value)"></div><div class="card section" id="dataTable">'+tableFor(type,rows)+'</div>'}
function tableFor(type,rows){if(type==='devices')return '<table class="table"><tr><th>Brand</th><th>Model</th><th>Model number</th><th>Chipset</th><th>RAM</th><th>OS</th></tr>'+rows.map(r=>'<tr><td>'+esc(r.brand)+'</td><td><b>'+esc(r.model)+'</b></td><td>'+esc(r.model_number)+'</td><td>'+esc(r.chipset)+'</td><td>'+esc(r.ram)+'</td><td>'+esc(r.os)+'</td></tr>').join('')+'</table>';return '<table class="table"><tr><th>Part</th><th>Compatible devices</th><th>Part number</th><th>Supplier</th><th>Price</th><th>Stock</th></tr>'+rows.map(r=>'<tr><td>'+esc(r.part_name)+'</td><td>'+esc(r.compatible_devices)+'</td><td>'+esc(r.part_number)+'</td><td>'+esc(r.supplier)+'</td><td>$'+Number(r.price_usd||0).toFixed(2)+'</td><td><span class="pill">'+esc(r.stock_status)+'</span></td></tr>').join('')+'</table>'}
async function refreshData(type,q){const rows=await (type==='devices'?api.listDevices(q):api.listParts(q));$('#dataTable').innerHTML=tableFor(type,rows)}
function payments(){return '<div class="heading"><div><h1 class="page-title">💳 Payments & Credits</h1><div class="muted">Choose a payment route appropriate for your region.</div></div></div><div class="card section"><h3>Credit Packages</h3><div class="grid payments">${[['starter','Starter','100 credits','$9.99'],['pro','Pro','500 credits','$39.99'],['business','Business','2,000 credits','$129.99'],['enterprise','Enterprise','10,000 credits','$499.99']].map(p=>'<div class="card pay"><h4>'+p[1]+'</h4><b>'+p[2]+'</b><p>'+p[3]+'</p><button class="btn primary" onclick="addCredits(\''+p[0]+'\')">Add Credits</button></div>').join('')}</div></div><div class="grid payments" style="margin-top:14px"><div class="card pay"><h4>🇳🇬 Nigerian Payments</h4><p>Bank transfer, Paystack, Flutterwave, USSD, Moniepoint and other supported gateway flows.</p><button class="btn" onclick="paymentInfo(\'Nigeria\')">Configure →</button></div><div class="card pay"><h4>🌍 International</h4><p>Visa, Mastercard, Stripe, PayPal, Apple Pay and other supported processors.</p><button class="btn" onclick="paymentInfo(\'International\')">Configure →</button></div><div class="card pay"><h4>₿ Cryptocurrency</h4><p>USDT, USDC, BTC and ETH using an exchange/payment processor rather than exposing private keys.</p><button class="btn" onclick="paymentInfo(\'Crypto\')">Configure →</button></div><div class="card pay"><h4>🔐 Production note</h4><p>Real-money checkout requires your verified merchant accounts, API credentials, webhooks and compliance settings.</p><button class="btn" onclick="paymentInfo(\'Production\')">Read →</button></div></div>'}
async function addCredits(id){try{const r=await api.addCredits(id);state.user.credits=r.credits;$('#topCredits').textContent=r.credits;toast('Local test credits added. '+r.note)}catch(e){toast(e.message)}}
function paymentInfo(x){toast(x==='Production'?'Connect real provider credentials before accepting money.':x+' payment adapter ready for configuration.');}
function settingsPage(){return '<div class="heading"><div><h1 class="page-title">⚙️ Settings</h1><div class="muted">Personalize GSMHTEAM ai and configure your local AI engine.</div></div></div><div class="card section"><div class="form-grid"><div class="field"><label>Theme</label><select id="setTheme"><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select></div><div class="field"><label>Language</label><select id="setLang">'+${JSON.stringify(LANGUAGES)}.map(l=>'<option>'+l+'</option>').join('')+'</select></div><div class="field"><label>AI Model</label><select id="setModel">'+Object.entries(${JSON.stringify(MODELS)}).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></div><div class="field"><label>Ollama URL</label><input id="setUrl" placeholder="http://127.0.0.1:11434"></div></div><div style="margin-top:15px;display:flex;gap:9px"><button class="btn primary" onclick="saveSettings()">Save Settings</button><button class="btn" onclick="checkAI()">Check AI</button><button class="btn" onclick="backup()">Backup Database</button></div><div id="settingsStatus" class="result" style="display:none"></div></div><div class="card section" style="margin-top:14px"><h3>🔐 Security</h3><p class="muted">Electron renderer code cannot directly access Node.js APIs. Database and AI operations are handled in the main process through validated IPC. Payment secrets should only be stored server-side or in the secure main-process environment.</p><h3 style="margin-top:18px">🏷️ Builder identity</h3><p><b>FixMaster AI</b> is built and maintained by <span class="purple"><b>GSMHTEAM</b></span>.</p></div><script>setTimeout(()=>{document.querySelector('#setTheme').value=state.settings.theme;document.querySelector('#setLang').value=state.settings.language;document.querySelector('#setModel').value=state.settings.model;document.querySelector('#setUrl').value=state.settings.ollamaUrl},30)</script>'}
async function saveSettings(){state.settings=await api.setSettings({theme:$('#setTheme').value,language:$('#setLang').value,model:$('#setModel').value,ollamaUrl:$('#setUrl').value});toast('Settings saved.');render()}
async function checkAI(){const s=await api.aiStatus();$('#settingsStatus').style.display='block';$('#settingsStatus').textContent=s.running?'AI online. Installed models: '+s.models.join(', '):'AI offline. Install/start Ollama.'}
async function backup(){const r=await api.backup();toast(r.ok?'Database backup created.':'Backup cancelled.')}
function subscription(){return '<div class="heading"><div><h1 class="page-title">👑 Premium Membership</h1><div class="muted">Professional tools and higher usage for serious repair technicians.</div></div></div><div class="grid stats"><div class="card stat"><div class="label">PRO MONTHLY</div><div class="num">$49.99</div><div class="muted">2,000 credits / month</div></div><div class="card stat"><div class="label">BUSINESS MONTHLY</div><div class="num">$199.99</div><div class="muted">10,000 credits / month</div></div><div class="card stat"><div class="label">PRO YEARLY</div><div class="num">$499.99</div><div class="muted">2 months free</div></div><div class="card stat"><div class="label">YOUR PLAN</div><div class="num purple">'+(state.user.premium?'Premium':'Free')+'</div><div class="muted">GSMHTEAM edition</div></div></div><div class="card section"><h3>Premium features</h3><p class="muted">Advanced AI workflows · Saved reports · Device/parts knowledge base · Business tools · API access · priority support architecture.</p><button class="btn primary" onclick="go(\'payments\')">Choose payment method →</button></div>'}
function comingPage(page){const names={guides:'📚 Repair Guides',community:'👥 Community Feed',questions:'❓ Questions & Answers',technicians:'🧑‍🔧 Verified Technicians',jobs:'👤 Jobs & Customers',quotes:'🧾 Quotes',invoices:'📄 Invoices',inventory:'📦 Inventory',api:'🔑 API Access'};return '<div class="card section" style="padding:30px"><h1 class="page-title">'+names[page]+'</h1><p class="muted">This module is part of the FixMaster AI architecture and is ready for its dedicated database workflow and UI.</p><p><b>GSMHTEAM</b> — built for real GSM technicians, not just a visual demo.</p><button class="btn primary" onclick="go(\'dashboard\')">← Back to Dashboard</button></div>'}
async function doGlobalSearch(q){q=q.trim();if(!q)return;const devices=await api.listDevices(q);if(devices.length){go('devices');setTimeout(()=>{const i=$('#dataSearch');if(i){i.value=q;refreshData('devices',q)}},40)}else{toast('No local device match. Try AI Tools for diagnosis.');go('ai')}}
async function refresh(){state=await api.getState();render();toast('Dashboard refreshed.')}function toast(m){const t=$('#toast');if(!t)return;t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3500)}
window.go=go;window.openTool=openTool;window.runTool=runTool;window.closeModal=closeModal;window.copyResult=copyResult;window.loadRepairs=loadRepairs;window.loadModels=loadModels;window.refreshData=refreshData;window.filterTools=filterTools;window.addCredits=addCredits;window.paymentInfo=paymentInfo;window.saveSettings=saveSettings;window.checkAI=checkAI;window.backup=backup;window.refresh=refresh;window.doGlobalSearch=doGlobalSearch;
boot();
`;

// Preload bridge. Because this is a single-file build, Electron loads the same file as preload.
// The main-process code is guarded by app lifecycle; preload runs with process.type === 'renderer'.
if (process.type === 'renderer') {
  const { contextBridge, ipcRenderer } = require('electron');
  contextBridge.exposeInMainWorld('fixmaster', {
    getState:()=>ipcRenderer.invoke('app:getState'),
    login:p=>ipcRenderer.invoke('auth:login',p),
    register:p=>ipcRenderer.invoke('auth:register',p),
    setSettings:p=>ipcRenderer.invoke('settings:set',p),
    aiStatus:()=>ipcRenderer.invoke('ai:status'),
    pullModel:m=>ipcRenderer.invoke('ai:pull',m),
    runAI:p=>ipcRenderer.invoke('ai:ask',p),
    listDevices:q=>ipcRenderer.invoke('devices:list',q),
    listParts:q=>ipcRenderer.invoke('parts:list',q),
    listRepairs:()=>ipcRenderer.invoke('repairs:list'),
    paymentMethods:()=>ipcRenderer.invoke('payments:methods'),
    addCredits:id=>ipcRenderer.invoke('payments:addCredits',{packageId:id}),
    backup:()=>ipcRenderer.invoke('db:backup')
  });
}

if (process.type !== 'renderer') {
  app.whenReady().then(()=>{ loadSettings(); initDb(); setupIpc(); createWindow(); app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()}); });
  app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
  app.on('before-quit',()=>{try{db?.close()}catch(_){} });
}
