import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Papa from 'papaparse';
import Auth from './pages/Auth';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Check,
  ChevronDown, CircleHelp, Command, Database, FileSpreadsheet,
  GraduationCap, LayoutDashboard, Menu, MessageSquareText,
  Plus, Search, Settings2, ShieldCheck, Sparkles, Upload, X
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';

const seedRows = [
  { student_id:'STU001', name:'Aarav Sharma', department:'Computer Science', semester:4, attendance:92, subject:'Data Structures', marks:88, max_marks:100, result:'Pass' },
  { student_id:'STU002', name:'Diya Reddy', department:'Electronics', semester:4, attendance:84, subject:'Digital Systems', marks:76, max_marks:100, result:'Pass' },
  { student_id:'STU003', name:'Ishaan Patel', department:'Mechanical', semester:4, attendance:68, subject:'Thermodynamics', marks:42, max_marks:100, result:'Fail' },
  { student_id:'STU004', name:'Ananya Rao', department:'Computer Science', semester:4, attendance:96, subject:'Data Structures', marks:94, max_marks:100, result:'Pass' },
  { student_id:'STU005', name:'Kabir Nair', department:'Civil', semester:4, attendance:73, subject:'Structural Analysis', marks:58, max_marks:100, result:'Pass' },
  { student_id:'STU006', name:'Meera Iyer', department:'Electronics', semester:4, attendance:89, subject:'Digital Systems', marks:82, max_marks:100, result:'Pass' },
  { student_id:'STU007', name:'Reyansh Gupta', department:'Mechanical', semester:4, attendance:61, subject:'Thermodynamics', marks:38, max_marks:100, result:'Fail' },
  { student_id:'STU008', name:'Sara Khan', department:'Computer Science', semester:4, attendance:87, subject:'Data Structures', marks:79, max_marks:100, result:'Pass' },
  { student_id:'STU009', name:'Arjun Das', department:'Civil', semester:4, attendance:91, subject:'Structural Analysis', marks:73, max_marks:100, result:'Pass' },
  { student_id:'STU010', name:'Aadhya Menon', department:'Electronics', semester:4, attendance:78, subject:'Digital Systems', marks:67, max_marks:100, result:'Pass' },
  { student_id:'STU011', name:'Vivaan Joshi', department:'Mechanical', semester:4, attendance:82, subject:'Thermodynamics', marks:64, max_marks:100, result:'Pass' },
  { student_id:'STU012', name:'Myra Kapoor', department:'Computer Science', semester:4, attendance:55, subject:'Data Structures', marks:31, max_marks:100, result:'Fail' },
];

const initialColumns = Object.keys(seedRows[0]);
const navGroups = [
  { label:'WORKSPACE', items:[
    {to:'/', label:'Overview', icon:LayoutDashboard},
    {to:'/datasets', label:'Datasets', icon:Database},
    {to:'/ask', label:'Ask DataMind', icon:MessageSquareText, badge:'AI'},
    {to:'/insights', label:'Insights', icon:BarChart3},
  ]},
  { label:'MANAGE', items:[
    {to:'/activity', label:'Activity', icon:Activity},
    {to:'/settings', label:'Settings', icon:Settings2},
  ]},
];

async function loadSavedHistory() {
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  if (!session) {
    throw new Error('Your session has expired. Please log in again.');
  }

  const response = await fetch(
    `${import.meta.env.VITE_API_URL}/api/analytics/history`,
    {
      headers: {
        Authorization: `Bearer ${session.access_token}`
      }
    }
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Unable to load analysis history.');
  }

  if (!Array.isArray(data.history)) {
    throw new Error('The history response was invalid.');
  }

  return data.history;
}

function Dashboard({
  onLogout,
  loggingOut
}) {
  const location = useLocation();
  const [rows, setRows] = useState(seedRows);
  const [columns, setColumns] = useState(initialColumns);
  const [datasetName, setDatasetName] = useState('student_performance.csv');
  const [uploaded, setUploaded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [savedHistory, setSavedHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(location.pathname === '/activity');
  const [historyError, setHistoryError] = useState('');
  const [answer, setAnswer] = useState(null);
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState('');
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const marksKey = columns.find(c => /marks|score|grade|percentage|percent/i.test(c));
  const attendanceKey = columns.find(c => /attendance|present/i.test(c));
  const deptKey = columns.find(c => /department|dept|branch|class/i.test(c));
  const resultKey = columns.find(c => /result|status|outcome/i.test(c));

  const stats = useMemo(() => {
    const vals = marksKey ? rows.map(r=>Number(r[marksKey])).filter(Number.isFinite) : [];
    const attendance = attendanceKey ? rows.map(r=>Number(r[attendanceKey])).filter(Number.isFinite) : [];
    const passCount = resultKey ? rows.filter(r=>/pass|complete|promoted/i.test(String(r[resultKey]))).length : 0;
    return {
      students: rows.length,
      average: vals.length ? (vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1) : '—',
      attendance: attendance.length ? (attendance.reduce((a,b)=>a+b,0)/attendance.length).toFixed(1)+'%' : '—',
      passRate: resultKey && rows.length ? Math.round(passCount/rows.length*100)+'%' : '—',
      low: marksKey ? rows.filter(r=>Number(r[marksKey]) < 40).length : 0,
    };
  }, [rows, marksKey, attendanceKey, resultKey]);

  const departmentData = useMemo(() => {
    if (!deptKey || !marksKey) return [];
    const groups = {};
    rows.forEach(r => {
      const k = String(r[deptKey] || 'Unassigned');
      (groups[k] ||= []).push(Number(r[marksKey]));
    });
    return Object.entries(groups).map(([department, values]) => ({
      department: department.length > 13 ? department.slice(0,12)+'…' : department,
      average: Number((values.filter(Number.isFinite).reduce((a,b)=>a+b,0)/values.filter(Number.isFinite).length).toFixed(1)),
    })).filter(x=>Number.isFinite(x.average));
  }, [rows, deptKey, marksKey]);

  const attendanceData = useMemo(() => {
    if (!attendanceKey) return [];
    const buckets = [
      {range:'Below 60%', min:-Infinity, max:60},
      {range:'60–74%', min:60, max:75},
      {range:'75–89%', min:75, max:90},
      {range:'90%+', min:90, max:Infinity},
    ];
    return buckets.map(b=>({range:b.range, students:rows.filter(r=>Number(r[attendanceKey])>=b.min && Number(r[attendanceKey])<b.max).length}));
  }, [rows, attendanceKey]);

  const handleUpload = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      window.alert('Please upload a CSV file.');
      return;
    }
    Papa.parse(file, {
      header:true, skipEmptyLines:true, dynamicTyping:true,
      complete:(result) => {
        if (result.errors.length || !result.meta.fields?.length || !result.data.length) {
          window.alert('Could not read this CSV. Check that it has a header row and data.');
          return;
        }
        setRows(result.data);
        setColumns(result.meta.fields);
        setDatasetName(file.name);
        setUploaded(true);
        navigate('/datasets');
      },
      error:() => window.alert('CSV upload failed. Please try another file.'),
    });
  };


const askQuestion = async (text) => {
  const q = text.trim();

  if (!q || askLoading) return;

  if (!rows.length || !columns.length) {
    setAskError('Please upload a CSV dataset before asking a question.');
    return;
  }

  setAskLoading(true);
  setAskError('');
  setAnswer(null);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    if (!accessToken) {
      throw new Error('Your session has expired. Please log in again.');
    }

    const response = await fetch(
      `${import.meta.env.VITE_API_URL}/api/analytics/query`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          question: q,
          rows: rows,
          columns: columns
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Analytics request failed.');
    }

    if (!data.success) {
      throw new Error(data.error || 'The analytics agent could not complete the analysis.');
    }

    setAnswer(data);

    setHistory(old => [
      {
        question: q,
        time: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        })
      },
      ...old
    ]);

    setQuery('');
  } catch (error) {
    setAskError(error.message || 'Could not connect to the backend.');
  } finally {
    setAskLoading(false);
  }
};

  const fetchSavedHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      setSavedHistory(await loadSavedHistory());
    } catch (error) {
      setHistoryError(error.message || 'Unable to load analysis history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (location.pathname !== '/activity') {
      return undefined;
    }

    let active = true;

    loadSavedHistory()
      .then(data => {
        if (active) {
          setSavedHistory(data);
          setHistoryError('');
        }
      })
      .catch(error => {
        if (active) {
          setHistoryError(error.message || 'Unable to load analysis history.');
        }
      })
      .finally(() => {
        if (active) {
          setHistoryLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [location.pathname]);

  const pageTitle = {
    '/':'Overview','/datasets':'Dataset studio','/ask':'Ask DataMind',
    '/insights':'Insights','/activity':'Activity','/settings':'Settings'
  }[location.pathname] || 'DataMind';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen?'sidebar-open':''}`}>
        <div className="brand">
          <div className="brand-mark"><span></span><span></span><span></span></div>
          <div><div className="brand-name">datamind<span>.</span></div><div className="brand-caption">EDUCATION INTELLIGENCE</div></div>
          <button className="mobile-close icon-button" onClick={()=>setMobileOpen(false)} aria-label="Close menu"><X size={18}/></button>
        </div>
        <button className="workspace-switch">
          <div className="workspace-avatar">N</div>
          <div className="workspace-copy"><strong>Northstar University</strong><small>Institution workspace</small></div>
          <ChevronDown size={15}/>
        </button>
        <div className="nav-wrap">
          {navGroups.map(group=><div className="nav-group" key={group.label}>
            <div className="nav-label">{group.label}</div>
            {group.items.map(item=><NavLink end={item.to==='/'} onClick={()=>{setMobileOpen(false);if(item.to==='/activity'&&location.pathname!=='/activity'){setHistoryLoading(true);setHistoryError('');}}} className={({isActive})=>`nav-link ${isActive?'active':''}`} to={item.to} key={item.to}>
              <item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span>{item.badge&&<em>{item.badge}</em>}
            </NavLink>)}
          </div>)}
        </div>
        <div className="sidebar-bottom">
          <div className="usage-card">
            <div className="usage-top"><span>DATA WORKSPACE</span><span className="status-dot"></span></div>
            <strong>{rows.length.toLocaleString()} <small>records loaded</small></strong>
            <div className="usage-track"><i style={{width:'62%'}}/></div>
            <p>Local demo dataset · Read only</p>
          </div>
          <div className="profile-row">
            <div className="profile-avatar">KC</div>
            <div className="profile-copy"><strong>Krishna C.</strong><small>Administrator</small></div>
            <button
              type="button"
              className="logout-button"
              onClick={onLogout}
              disabled={loggingOut}
            >
              {loggingOut ? 'Logging out...' : 'Log out'}
            </button>
          </div>
        </div>
      </aside>

      {mobileOpen&&<button className="mobile-scrim" onClick={()=>setMobileOpen(false)} aria-label="Close navigation"/>}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={()=>setMobileOpen(true)} aria-label="Open menu"><Menu size={19}/></button>
            <div className="breadcrumb">Workspace <span>/</span> <strong>{pageTitle}</strong></div>
          </div>
          <div className="topbar-right">
            <div className="system-status"><span className="status-dot"/> All systems operational</div>
            <button className="help-button"><CircleHelp size={16}/> Help</button>
            <div className="top-avatar">KC</div>
          </div>
        </header>
        <div className="page-content">
          <Routes>
            <Route path="/" element={<Overview rows={rows} stats={stats} departmentData={departmentData} attendanceData={attendanceData} marksKey={marksKey} onUpload={()=>fileRef.current?.click()} datasetName={datasetName} />} />
            <Route path="/datasets" element={<Datasets rows={rows} columns={columns} datasetName={datasetName} uploaded={uploaded} onUpload={()=>fileRef.current?.click()} />} />
            <Route
                  path="/ask"
                  element={
                    <Ask
                      query={query}
                      setQuery={setQuery}
                      onAsk={askQuestion}
                      history={history}
                      rows={rows}
                      stats={stats}
                      marksKey={marksKey}
                      attendanceKey={attendanceKey}
                      answer={answer}
                      loading={askLoading}
                      error={askError}
                    />
                  }
                />
            <Route
              path="/insights"
              element={
                <Insights
                  rows={rows}
                  columns={columns}
                  stats={stats}
                  departmentData={departmentData}
                  attendanceData={attendanceData}
                />
              }
            />
            <Route
              path="/activity"
              element={
                <ActivityPage
                  history={savedHistory}
                  loading={historyLoading}
                  error={historyError}
                  onRefresh={fetchSavedHistory}
                />
              }
            />
            <Route path="/settings" element={<SettingsPage/>} />
          </Routes>
        </div>
        <footer className="app-footer"><span>DATAMIND AI <i>v0.1.0</i></span><span>Built for clearer academic decisions</span><span><ShieldCheck size={13}/> Read-only analytics</span></footer>
      </main>
      <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e=>{handleUpload(e.target.files?.[0]);e.target.value='';}} />
    </div>
  );
}

function PageHeading({eyebrow,title,description,action}) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function MetricCard({label,value,change,icon:Icon,detail}) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={17}/></div></div><div className="metric-value">{value}</div><div className="metric-bottom"><span className="metric-detail">{detail}</span>{change&&<span className="metric-change"><ArrowUpRight size={13}/>{change}</span>}</div></div>;
}
function Overview({rows,stats,departmentData,attendanceData,marksKey,onUpload,datasetName}) {
  const recent = rows.slice(0,5);
  return <>
    <PageHeading eyebrow="MONDAY, 08 DECEMBER 2026  /  ACADEMIC OVERVIEW" title="Good morning, Krishna." description="A clear view of academic performance across your institution."
      action={<button className="primary-button" onClick={onUpload}><Plus size={16}/> Add dataset</button>}/>
    <div className="dataset-banner"><div className="dataset-banner-icon"><FileSpreadsheet size={18}/></div><div><strong>{datasetName}</strong><span>Active dataset · {rows.length.toLocaleString()} records · Updated just now</span></div><div className="dataset-banner-status"><span className="status-dot"/> Connected</div><button className="text-button" onClick={onUpload}>Replace dataset <ArrowUpRight size={14}/></button></div>
    <div className="section-row"><div><h2>At a glance</h2><p>Key indicators from your current dataset</p></div><span className="subtle-label">LIVE DATASET</span></div>
    <div className="metrics-grid">
      <MetricCard label="STUDENT RECORDS" value={stats.students.toLocaleString()} detail="Records in active dataset" icon={GraduationCap}/>
      <MetricCard label="AVERAGE MARKS" value={stats.average==='—'?'—':stats.average+'/100'} detail="Across available mark values" icon={BarChart3}/>
      <MetricCard label="AVERAGE ATTENDANCE" value={stats.attendance} detail="Across available attendance values" icon={Activity}/>
      <MetricCard label="PASS RATE" value={stats.passRate} detail={stats.low?`${stats.low} records below 40 marks`:'Requires result/status column'} icon={Check}/>
    </div>
    <div className="dashboard-grid">
      <section className="panel chart-panel"><div className="panel-heading"><div><h3>Average marks by department</h3><p>Mean score for each department</p></div><button className="quiet-button" onClick={()=>location.href='/insights'}>View report <ArrowUpRight size={14}/></button></div>
        {departmentData.length?<div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={departmentData} margin={{top:12,right:8,left:-20,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9e8e2"/><XAxis dataKey="department" axisLine={false} tickLine={false} tick={{fill:'#77786f',fontSize:11}}/><YAxis domain={[0,100]} axisLine={false} tickLine={false} tick={{fill:'#92938a',fontSize:11}}/><Tooltip cursor={{fill:'#f3f3ee'}} contentStyle={{border:'1px solid #e7e7df',borderRadius:8,fontSize:12}}/><Bar dataKey="average" fill="#537b68" radius={[4,4,0,0]} maxBarSize={44}/></BarChart></ResponsiveContainer></div>:<EmptyChart message="Add department and marks columns to see this comparison."/>}
      </section>
      <section className="panel chart-panel"><div className="panel-heading"><div><h3>Attendance distribution</h3><p>Students grouped by attendance range</p></div><span className="chart-unit">STUDENTS</span></div>
        {attendanceData.length?<div className="chart-area"><ResponsiveContainer width="100%" height="100%"><AreaChart data={attendanceData} margin={{top:12,right:8,left:-20,bottom:0}}><defs><linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#9bb4a3" stopOpacity={0.42}/><stop offset="100%" stopColor="#9bb4a3" stopOpacity={0.02}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9e8e2"/><XAxis dataKey="range" axisLine={false} tickLine={false} tick={{fill:'#77786f',fontSize:10}}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{fill:'#92938a',fontSize:11}}/><Tooltip contentStyle={{border:'1px solid #e7e7df',borderRadius:8,fontSize:12}}/><Area type="monotone" dataKey="students" stroke="#537b68" strokeWidth={2} fill="url(#attFill)"/></AreaChart></ResponsiveContainer></div>:<EmptyChart message="Add an attendance column to see the distribution."/>}
      </section>
    </div>
    <section className="panel table-panel"><div className="panel-heading"><div><h3>Student records</h3><p>A sample of the records in your dataset</p></div><span className="record-count">Showing {Math.min(5,rows.length)} of {rows.length}</span></div>
      <StudentTable rows={recent} columns={Object.keys(rows[0]||{})} nameKey={Object.keys(rows[0]||{}).find(c=>/name|student/i.test(c))} marksKey={marksKey}/>
    </section>
    <div className="insight-strip"><div className="insight-mark"><Sparkles size={17}/></div><div><strong>Ready to ask your data a question?</strong><p>Explore patterns, compare departments or identify students who may need support.</p></div><a href="/ask" className="insight-link">Open DataMind <ArrowUpRight size={14}/></a></div>
  </>;
}
function EmptyChart({message}) { return <div className="empty-chart"><BarChart3 size={23}/><span>{message}</span></div>; }
function StudentTable({rows,columns,nameKey,marksKey}) {
  const visible = columns.slice(0,5);
  return <div className="table-scroll"><table><thead><tr>{visible.map(c=><th key={c}>{c.replaceAll('_',' ')}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{visible.map(c=><td key={c}>{c===nameKey?<strong>{String(r[c]??'—')}</strong>:c===marksKey?<span className={`score-pill ${Number(r[c])<40?'score-low':''}`}>{r[c]}</span>:String(r[c]??'—')}</td>)}</tr>)}</tbody></table></div>;
}
function Datasets({rows,columns,datasetName,uploaded,onUpload}) {
  const [search,setSearch]=useState('');
  const filtered=rows.filter(r=>Object.values(r).some(v=>String(v).toLowerCase().includes(search.toLowerCase())));
  return <>
    <PageHeading eyebrow="DATA MANAGEMENT" title="Dataset studio" description="Bring your institution's records into one place. Inspect the structure before asking questions." action={<button className="primary-button" onClick={onUpload}><Upload size={16}/> Upload CSV</button>}/>
    <div className="dataset-summary-grid">
      <div className="dataset-summary"><span>ACTIVE DATASET</span><strong>{datasetName}</strong><small><span className="status-dot"/> {uploaded?'Uploaded in this session':'Sample dataset loaded'}</small></div>
      <div className="dataset-summary"><span>RECORDS</span><strong>{rows.length.toLocaleString()}</strong><small>Rows available for analysis</small></div>
      <div className="dataset-summary"><span>FIELDS</span><strong>{columns.length}</strong><small>Detected columns</small></div>
      <div className="dataset-summary"><span>ACCESS MODE</span><strong>Read only</strong><small><ShieldCheck size={13}/> No write operations</small></div>
    </div>
    <section className="panel schema-panel"><div className="panel-heading"><div><h3>Column structure</h3><p>Detected fields and inferred data types</p></div><span className="record-count">{columns.length} fields</span></div><div className="schema-grid">{columns.map(c=>{const vals=rows.map(r=>r[c]).filter(v=>v!==''&&v!=null);const type=vals.length&&vals.every(v=>typeof v==='number')?'Number':vals.length&&vals.every(v=>/^(true|false)$/i.test(String(v)))?'Boolean':'Text';return <div className="schema-item" key={c}><div className="schema-type">{type==='Number'?'#':type==='Boolean'?'◉':'Aa'}</div><div><strong>{c}</strong><small>{type} · {vals.length} non-empty</small></div><span className="schema-check"><Check size={13}/></span></div>})}</div></section>
    <section className="panel table-panel"><div className="panel-heading"><div><h3>Data preview</h3><p>Review the first records and search across fields</p></div><div className="table-actions"><div className="table-search"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search records"/></div><span className="record-count">{filtered.length} rows</span></div></div><StudentTable rows={filtered.slice(0,50)} columns={columns} nameKey={columns.find(c=>/name|student/i.test(c))} marksKey={columns.find(c=>/marks|score/i.test(c))}/></section>
    <div className="notice"><ShieldCheck size={16}/><span><strong>Read-only by design.</strong> Your uploaded CSV is parsed in this browser session. No records are modified or deleted.</span></div>
  </>;
}
function Ask({
  query,
  setQuery,
  onAsk,
  history,
  rows,
  stats,
  marksKey,
  attendanceKey,
  answer,
  loading,
  error
}) {
  const prompts = [
    'Which department has the highest average marks?',
    'How many students have attendance below 75%?',
    'Show students scoring below 40 marks.',
    'Compare academic performance across departments.'
  ];

  const plan = answer?.plan;
  const result = answer?.result;
  const resultRows = Array.isArray(result?.rows) ? result.rows : [];
  const resultColumns = Array.isArray(result?.columns)
    ? result.columns
    : resultRows.length > 0
      ? Object.keys(resultRows[0])
      : [];

  const isClarification =
    plan?.operation === 'clarify' ||
    result?.operation === 'clarify' ||
    result?.clarificationRequired === true;

  return (
    <>
      <PageHeading
        eyebrow="NATURAL LANGUAGE ANALYTICS"
        title="Ask your data."
        description="Ask a question in plain language. DataMind will analyse your active dataset."
      />

      <div className="ask-layout">
        <div className="ask-main">
          <div className="ask-intro">
            <div className="ask-symbol">
              <Command size={22} />
            </div>
            <h2>What would you like to understand?</h2>
            <p>Ask in plain language. No SQL knowledge required.</p>
          </div>

          <form
            className="question-box"
            onSubmit={e => {
              e.preventDefault();
              onAsk(query);
            }}
          >
            <textarea
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="e.g. Which department has the lowest average marks?"
              rows={3}
            />

            <div className="question-bottom">
              <span>
                <ShieldCheck size={13} />
                Analysis uses your active dataset
              </span>

              <button
                className="primary-button"
                disabled={!query.trim() || loading || !rows.length}
                type="submit"
              >
                {loading ? 'Analyzing...' : 'Submit question'}
                <ArrowUpRight size={15} />
              </button>
            </div>
          </form>

          <div className="suggestions">
            <div className="suggestions-label">TRY ASKING</div>

            {prompts.map(prompt => (
              <button
                className="suggestion"
                key={prompt}
                onClick={() => setQuery(prompt)}
                type="button"
              >
                {prompt}
                <ArrowUpRight size={13} />
              </button>
            ))}
          </div>

          {loading && (
            <div className="notice">
              <span className="status-dot" />
              <span>
                DataMind is interpreting your question and analysing the dataset...
              </span>
            </div>
          )}

          {error && (
            <div className="notice" style={{ color: '#a13e32' }}>
              <strong>Analysis failed:</strong> {error}
            </div>
          )}

          {answer && (
            <section className="panel table-panel">
              <div className="panel-heading">
                <div>
                  <h3>
                    {isClarification ? 'Clarification needed' : 'Analysis result'}
                  </h3>
                  <p>{answer.question}</p>
                </div>

                <span className="subtle-label">
                  {isClarification ? 'NEEDS INPUT' : 'COMPLETED'}
                </span>
              </div>

              {isClarification ? (
                <div style={{ padding: '18px 0' }}>
                  <h3>Could you clarify?</h3>
                  <p>
                    {result?.message ||
                      result?.summary ||
                      plan?.explanation ||
                      'The question is unclear. Please provide more details so DataMind can analyse the correct information.'}
                  </p>
                </div>
              ) : (
                <>
                  <div style={{ padding: '18px 0' }}>
                    <h3>What we found</h3>
                    <p>
                      {result?.summary ||
                        result?.explanation ||
                        'The requested calculation was completed.'}
                    </p>
                  </div>

                  {(resultRows.length > 0 || plan?.operation === 'filter_below') && (
                    <>
                      <div style={{ padding: '18px 0 8px' }}>
                        <h3>
                          {plan?.operation === 'filter_below' &&
                          plan.column &&
                          plan.threshold !== null &&
                          plan.threshold !== undefined
                            ? 'Matching student records'
                            : 'Data returned'}
                        </h3>
                        <p>
                          {plan?.operation === 'filter_below'
                            ? `${resultRows.length} matching records found in your dataset.`
                            : `${resultRows.length} result${resultRows.length === 1 ? '' : 's'} returned.`}
                        </p>
                      </div>

                      {resultRows.length > 0 && resultColumns.length > 0 ? (
                        <div className="table-scroll">
                          <table>
                            <thead>
                              <tr>
                                {resultColumns.map(column => (
                                  <th key={column}>
                                    {column.replaceAll('_', ' ')}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {resultRows.map((row, index) => (
                                <tr key={index}>
                                  {resultColumns.map(column => (
                                    <td key={column}>
                                      {String(row[column] ?? '—')}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p>No students matched this condition.</p>
                      )}

                      {plan?.operation === 'filter_below' && result?.explanation && (
                        <div style={{ padding: '12px 0' }}>
                          <h3>Explanation</h3>
                          <p>{result.explanation}</p>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {history.length > 0 && (
            <div className="recent-questions">
              <div className="section-row">
                <div>
                  <h2>Recent questions</h2>
                  <p>Questions submitted in this session</p>
                </div>
              </div>

              {history.map((item, index) => (
                <div className="history-item" key={index}>
                  <MessageSquareText size={16} />
                  <span>{item.question}</span>
                  <small>{item.time}</small>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="ask-context">
          <div className="context-title">CURRENT CONTEXT</div>

          <div className="context-dataset">
            <FileSpreadsheet size={17} />

            <div>
              <strong>Active dataset</strong>
              <span>{rows.length} records loaded</span>
            </div>

            <span className="status-dot" />
          </div>

          <div className="context-divider" />

          <div className="context-title">AVAILABLE SIGNALS</div>

          {[
            {
              label: 'Marks / scores',
              value: marksKey ? 'Detected' : 'Not detected'
            },
            {
              label: 'Attendance',
              value: attendanceKey ? 'Detected' : 'Not detected'
            },
            {
              label: 'Student count',
              value: stats.students.toLocaleString()
            }
          ].map(item => (
            <div className="context-row" key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}

          <div className="context-divider" />

          <div className="privacy-note">
            <ShieldCheck size={15} />
            <span>
              Read-only analysis. DataMind calculates results without changing
              your source dataset.
            </span>
          </div>
        </aside>
      </div>
    </>
  );
}
function Insights({
  rows,
  columns,
  stats,
  departmentData,
  attendanceData
}) {
  const [aiInsights, setAiInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  async function generateInsights() {
    try {
      setInsightsLoading(true);
      setInsightsError('');
      setAiInsights(null);

      const {
        data: { session },
        error: sessionError
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      if (!session) {
        throw new Error('Please log in to generate insights.');
      }

      if (!rows?.length || !columns?.length) {
        throw new Error('Upload a CSV dataset before generating insights.');
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_URL}/api/analytics/insights`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            rows,
            columns
          })
        }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate insights.');
      }

      if (!data.insights || !Array.isArray(data.insights.insights)) {
        throw new Error('The insights response was invalid.');
      }

      setAiInsights(data.insights);
    } catch (error) {
      console.error('Insights generation error:', error);
      setInsightsError(error.message || 'Failed to generate insights.');
    } finally {
      setInsightsLoading(false);
    }
  }

  return <>
    <PageHeading eyebrow="ACADEMIC INTELLIGENCE" title="Insights" description="Explore the signals present in your active dataset." action={<span className="subtle-label">BASED ON {rows.length} RECORDS</span>}/>

    <section className="panel ai-insights-panel">
      <div className="panel-heading">
        <div>
          <h3>Education intelligence</h3>
          <p>AI-generated findings from your uploaded dataset</p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={generateInsights}
          disabled={insightsLoading || !rows?.length || !columns?.length}
        >
          {insightsLoading
            ? 'Analyzing dataset...'
            : aiInsights
              ? 'Refresh insights'
              : 'Generate insights'}
        </button>
      </div>

      {insightsLoading && (
        <div className="empty-state">
          <strong>Analyzing education data...</strong>
          <span>Calculating patterns and preparing recommendations.</span>
        </div>
      )}

      {insightsError && (
        <div className="empty-state">
          <strong>Unable to generate insights</strong>
          <span>{insightsError}</span>
        </div>
      )}

      {!aiInsights && !insightsLoading && !insightsError && (
        <div className="empty-state">
          <strong>Ready to analyze</strong>
          <span>Generate AI-powered findings from your current CSV dataset.</span>
        </div>
      )}

      {aiInsights && (
        <div className="ai-insights-content">
          <div className="insights-overview">
            <h4>Dataset overview</h4>
            <p>{aiInsights.overview}</p>
          </div>

          <div className="ai-insights-list">
            {aiInsights.insights.map((insight, index) => (
              <article className="ai-insight-card" key={index}>
                <div className="ai-insight-top">
                  <h4>{insight.title}</h4>
                  <span className={`priority priority-${insight.priority}`}>
                    {insight.priority}
                  </span>
                </div>

                <small>{insight.category}</small>
                <p>{insight.evidence}</p>

                <div className="insight-recommendation">
                  <strong>Recommended action</strong>
                  <p>{insight.recommendation}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>

    <div className="metrics-grid insight-metrics"><MetricCard label="AVERAGE MARKS" value={stats.average} detail="Mean of available scores" icon={BarChart3}/><MetricCard label="AVERAGE ATTENDANCE" value={stats.attendance} detail="Mean of available attendance" icon={Activity}/><MetricCard label="LOW-SCORING RECORDS" value={stats.low} detail="Marks below 40" icon={ArrowDownRight}/><MetricCard label="PASS RATE" value={stats.passRate} detail="Requires result column" icon={Check}/></div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-heading"><div><h3>Department performance</h3><p>Average marks by department</p></div></div>{departmentData.length?<div className="chart-area tall"><ResponsiveContainer width="100%" height="100%"><BarChart data={departmentData} margin={{top:12,right:8,left:-20,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9e8e2"/><XAxis dataKey="department" axisLine={false} tickLine={false} tick={{fill:'#77786f',fontSize:11}}/><YAxis domain={[0,100]} axisLine={false} tickLine={false} tick={{fill:'#92938a',fontSize:11}}/><Tooltip/><Bar dataKey="average" fill="#537b68" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>:<EmptyChart message="Department and marks columns are required."/>}</section>
    <section className="panel chart-panel"><div className="panel-heading"><div><h3>Attendance ranges</h3><p>Distribution of student records</p></div></div>{attendanceData.length?<div className="chart-area tall"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={attendanceData} dataKey="students" nameKey="range" cx="50%" cy="48%" innerRadius={62} outerRadius={100} paddingAngle={3}>{attendanceData.map((x,i)=><Cell key={i} fill={['#456b58','#789582','#a9b9a9','#d5d9cd'][i]}/>)}</Pie><Tooltip/><text x="50%" y="46%" textAnchor="middle" className="pie-center">{rows.length}</text><text x="50%" y="54%" textAnchor="middle" className="pie-caption">records</text></PieChart></ResponsiveContainer></div>:<EmptyChart message="An attendance column is required."/>}</section></div>
    <section className="panel table-panel"><div className="panel-heading"><div><h3>Department summary</h3><p>Calculated from the active dataset</p></div></div>{departmentData.length?<div className="table-scroll"><table><thead><tr><th>DEPARTMENT</th><th>AVERAGE MARKS</th><th>DATA BASIS</th></tr></thead><tbody>{[...departmentData].sort((a,b)=>a.average-b.average).map(d=><tr key={d.department}><td><strong>{d.department}</strong></td><td>{d.average}</td><td>Mean of available scores</td></tr>)}</tbody></table></div>:<EmptyChart message="No department-level analysis available for these columns."/>}</section>
    <div className="notice"><Activity size={16}/><span>These are descriptive statistics from the uploaded data, not causal conclusions or predictions.</span></div>
  </>;
}
function ActivityPage({ history = [], loading, error, onRefresh }) {
  function formatDate(date) {
    if (!date) return 'Date unavailable';

    return new Date(date).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getSummary(item) {
    const result = item.result?.result || item.result || {};

    return (
      result.summary ||
      result.explanation ||
      item.result?.summary ||
      'Analysis completed and saved successfully.'
    );
  }

  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE LOG"
        title="Activity"
        description="A record of your saved AI analytics and previous questions."
      />

      <section className="panel table-panel">
        <div className="panel-heading">
          <div>
            <h3>Recent activity</h3>
            <p>{history.length} saved analyses</p>
          </div>

          <button
            type="button"
            className="quiet-button"
            onClick={onRefresh}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {loading ? (
          <div className="empty-state">
            <strong>Loading your activity...</strong>
            <span>Retrieving saved analyses from Supabase.</span>
          </div>
        ) : error ? (
          <div className="empty-state">
            <strong>Unable to load activity</strong>
            <span>{error}</span>
            <button type="button" className="quiet-button" onClick={onRefresh}>
              Try again
            </button>
          </div>
        ) : history.length > 0 ? (
          history.map(item => (
            <div className="history-item" key={item.id}>
              <MessageSquareText size={18} />

              <div className="history-content">
                <strong>{item.question}</strong>
                <p>{getSummary(item)}</p>
                <small>{formatDate(item.created_at)}</small>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <Activity size={24} />
            <strong>No activity yet</strong>
            <span>Your saved analysis questions will appear here.</span>
          </div>
        )}
      </section>
    </>
  );
}
function SettingsPage() {
  return <><PageHeading eyebrow="PREFERENCES" title="Settings" description="Workspace and data handling information."/><section className="panel settings-panel"><div className="settings-row"><div><strong>Data access mode</strong><p>Uploaded datasets are currently processed in your browser.</p></div><span className="setting-pill"><ShieldCheck size={13}/> Read only</span></div><div className="settings-row"><div><strong>AI provider</strong><p>Gemini analytics requests are sent securely through the backend.</p></div><span className="setting-pill muted">Backend connected</span></div><div className="settings-row"><div><strong>Authentication</strong><p>Supabase session authentication protects this workspace.</p></div><span className="setting-pill"><ShieldCheck size={13}/> Protected</span></div></section><div className="notice"><ShieldCheck size={16}/><span>Never place AI API keys in frontend code. Gemini credentials are stored only in backend environment variables.</span></div></>;
}

export default function App() {
  const { user, signOut } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      const { error } = await signOut();

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('Logout failed:', error);
      window.alert(error.message || 'Unable to log out');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <Auth mode="login" />}
      />
      <Route
        path="/signup"
        element={user ? <Navigate to="/" replace /> : <Auth mode="signup" />}
      />
      <Route
        path="*"
        element={
          <ProtectedRoute>
            <Dashboard
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
