import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { 
  ShieldCheck, Trash2, Edit2, AlertTriangle, Plus, Repeat,
  CheckCircle2, Zap, PlusCircle, Layers, ChevronDown, ChevronRight, TrendingUp, 
  Coffee, Rocket, Smile, Trophy, Printer, ClipboardList, MessageSquare, 
  Send, Archive, XCircle, CalendarDays
} from 'lucide-react';

// ==========================================
// 0. 全域設定與工具函式
// ==========================================
const GROUPS = ['人事', '會計', '總務', '教務', '保育', '其他'];

// 計算進度
const calcProg = (tasks) => {
  if (!tasks || tasks.length === 0) return 0;
  return Math.round((tasks.filter(t => t.completed).length / tasks.length) * 100);
};

// 🛠️ 智慧命名
const generateSmartName = (name) => {
  if (!name) return "";
  let newName = name.replace(/(\d+)(?=\s*月)/g, (match, num) => {
    let n = parseInt(num);
    return n === 12 ? 1 : n + 1;
  });
  if (newName === name) {
    newName = name.replace(/第(\d+)/g, (match, num) => `第${parseInt(num) + 1}`)
                  .replace(/Q(\d+)/i, (match, num) => `Q${parseInt(num) % 4 + 1}`)
                  .replace(/(\d+)(?=\s*季)/g, (match, num) => parseInt(num) >= 4 ? 1 : parseInt(num) + 1);
  }
  return newName === name ? `${name} (下一期)` : newName;
};

// 🛠️ 日期運算核心
const calculateCycleDates = (cycleConfig, baseDate = new Date(), isNextCycle = false) => {
  if (!cycleConfig) return { startDate: '', endDate: '' };
  const { frequency = 1, startDay = 1, endDay = 30 } = cycleConfig; 
  const y = baseDate.getFullYear();
  const m = baseDate.getMonth();
  const monthOffset = isNextCycle ? parseInt(frequency) : 0;

  const nextStart = new Date(y, m + monthOffset, parseInt(startDay));
  let nextEnd = new Date(nextStart);
  
  let endMonthAdd = parseInt(frequency) > 1 ? parseInt(frequency) - 1 : 0; 
  if (parseInt(endDay) < parseInt(startDay) || cycleConfig.isCrossMonth) {
     endMonthAdd += 1;
  }
  nextEnd.setMonth(nextEnd.getMonth() + endMonthAdd);
  nextEnd.setDate(parseInt(endDay));

  const toLocalISO = (date) => {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().split('T')[0];
  }

  return { startDate: toLocalISO(nextStart), endDate: toLocalISO(nextEnd) };
};

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<StaffDashboard />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </Router>
  );
}

// ==========================================
// 1. 前台頁面 (老師端)
// ==========================================
function StaffDashboard() {
  const [projects, setProjects] = useState([]);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [currentProject, setCurrentProject] = useState(null);
  const [commentInput, setCommentInput] = useState("");
  const messagesEndRef = useRef(null);
  const [quickTask, setQuickTask] = useState({ text: '', deadline: '', owner: '' });
  
  const [newProject, setNewProject] = useState({ 
      name: '', owner: '', startDate: '', endDate: '', 
      isRecurring: false, 
      cycleConfig: { frequency: 1, startDay: 1, endDay: 30, isCrossMonth: false },
      groups: [], tasks: [], comments: [], status: 'Active' 
  });
  const [newTaskInput, setNewTaskInput] = useState({ text: '', deadline: '' });
  const navigate = useNavigate();
  const today = new Date();
  today.setHours(0,0,0,0);

  // 前台自動連動日期
  useEffect(() => {
    if (newProject.isRecurring && newProject.cycleConfig) {
        const dates = calculateCycleDates(newProject.cycleConfig, new Date(), false);
        setNewProject(prev => ({ ...prev, startDate: dates.startDate, endDate: dates.endDate }));
    }
  }, [newProject.isRecurring, newProject.cycleConfig.frequency, newProject.cycleConfig.startDay, newProject.cycleConfig.endDay, newProject.cycleConfig.isCrossMonth]);

  useEffect(() => {
    fetchProjects();
    const sub = supabase.channel('staff').on('postgres_changes',{event:'*',schema:'public',table:'projects'},()=>fetchProjects()).subscribe();
    return () => supabase.removeChannel(sub);
  }, []);

  useEffect(() => {
    if (showCommentModal && messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
  }, [showCommentModal, currentProject]);

  const fetchProjects = async () => {
    const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: true });
    if (data) setProjects(data.map(d => ({ ...d.data, db_id: d.id })));
  };

  const handleToggle = async (pid, tid) => {
    const p = projects.find(x => x.id === pid);
    if (p.status === 'Closed') return alert('此專案已結案，無法更動任務囉！');
    const updated = { ...p, tasks: (p.tasks || []).map(t => t.id === tid ? { ...t, completed: !t.completed } : t) };
    await supabase.from('projects').update({ data: updated }).eq('id', p.db_id);
  };

  const addQuickTask = async () => {
    if (!quickTask.text) return;
    const updated = { ...currentProject, tasks: [...(currentProject.tasks || []), { id: Date.now(), ...quickTask, completed: false }] };
    await supabase.from('projects').update({ data: updated }).eq('id', currentProject.db_id);
    setShowQuickModal(false);
  };

  const handleAddComment = async () => {
    if (!commentInput.trim()) return;
    const newComment = { id: Date.now(), text: commentInput, user: '老師', time: new Date().toLocaleString('zh-TW', { hour12: false, month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' }) };
    const updatedProject = { ...currentProject, comments: [...(currentProject.comments || []), newComment] };
    setCurrentProject(updatedProject); setCommentInput("");
    await supabase.from('projects').update({ data: updatedProject }).eq('id', currentProject.db_id);
  };

  const stats = useMemo(() => {
    let total = 0, done = 0, overdue = 0, urgent = 0;
    projects.filter(p => p.status !== 'Closed').forEach(p => { 
      (p.tasks || []).forEach(t => { total++; if (t.completed) done++; else if (t.deadline) { const diff = Math.ceil((new Date(t.deadline) - today) / (86400000)); if (diff < 0) overdue++; else if (diff <= 3) urgent++; } });
    });
    return { overdue, urgent, done, percent: total ? Math.round((done/total)*100) : 0 };
  }, [projects, today]);

  const renderDeadlineBadge = (deadline, completed) => {
    if (!deadline || completed) return null;
    const diff = Math.ceil((new Date(deadline) - today) / (86400000));
    if (diff < 0) return <span className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-600 rounded-lg font-black animate-pulse border border-rose-200">哎呀逾期 {Math.abs(diff)}天</span>;
    if (diff <= 3) return <span className="text-[10px] px-2 py-0.5 bg-orange-100 text-orange-600 rounded-lg font-black border border-orange-200">快快！剩 {diff}天</span>;
    return <span className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-400 rounded-lg font-bold border border-blue-100">{diff}天</span>;
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#FFF9F2] font-sans overflow-x-hidden">
      {/* Header */}
      <div className="bg-white border-b-8 border-orange-50 p-5 px-6 z-30 shadow-sm sticky top-0">
        <div className="max-w-7xl mx-auto flex flex-col gap-5">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="bg-gradient-to-br from-orange-400 to-rose-400 p-3 rounded-[1.5rem] text-white shadow-lg shadow-orange-100 -rotate-3"><Rocket size={28} fill="currentColor"/></div>
              <div><h1 className="font-black text-slate-700 text-2xl tracking-tighter">園務小幫手</h1><p className="text-xs text-orange-400 font-bold flex items-center gap-1">今天也要充滿活力唷！ <Smile size={14}/></p></div>
            </div>
            <div className="flex items-center gap-4">
              <button onClick={() => setShowAddModal(true)} className="bg-gradient-to-r from-orange-500 to-rose-500 text-white px-6 md:px-8 py-3 md:py-4 rounded-[1.8rem] font-black text-sm md:text-base shadow-xl shadow-orange-200 active:scale-90 flex items-center gap-2 transition-all border-b-4 border-orange-700/20"><PlusCircle size={22} strokeWidth={3}/> <span className="hidden md:inline">啟動新專案</span><span className="md:hidden">新增</span></button>
              <button onClick={()=>navigate('/admin')} className="p-4 bg-slate-50 text-slate-400 rounded-2xl border-2 border-slate-100 hover:text-emerald-500 transition-all"><ShieldCheck size={26}/></button>
            </div>
          </div>
          <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-hide">
            <div className="flex-shrink-0 flex items-center gap-3 bg-blue-50/50 border-2 border-blue-100 px-6 py-3 rounded-[1.5rem]"><div className="bg-blue-400 p-1.5 rounded-lg text-white"><TrendingUp size={16}/></div><div className="flex flex-col"><span className="text-[10px] font-black text-blue-400 uppercase">加油進度</span><span className="text-lg font-black text-slate-700">{stats.percent}%</span></div></div>
            <div className={`flex-shrink-0 flex items-center gap-3 bg-rose-50/50 border-2 px-6 py-3 rounded-[1.5rem] ${stats.overdue > 0 ? 'border-rose-200 animate-pulse' : 'border-slate-100'}`}><div className={`p-1.5 rounded-lg text-white ${stats.overdue > 0 ? 'bg-rose-500' : 'bg-slate-300'}`}><AlertTriangle size={16}/></div><div className="flex flex-col"><span className="text-[10px] font-black text-slate-400 uppercase">哎呀逾期</span><span className={`text-lg font-black ${stats.overdue > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{stats.overdue}</span></div></div>
            <div className="flex-shrink-0 flex items-center gap-3 bg-orange-50/50 border-2 border-orange-100 px-6 py-3 rounded-[1.5rem]"><div className="bg-orange-400 p-1.5 rounded-lg text-white"><Zap size={16}/></div><div className="flex flex-col"><span className="text-[10px] font-black text-orange-400 uppercase">火速處理</span><span className="text-lg font-black text-orange-600">{stats.urgent}</span></div></div>
          </div>
        </div>
      </div>

      {/* 專案卡片 */}
      <div className="flex-1 overflow-x-auto p-4 md:p-6 flex flex-col md:flex-row gap-6 bg-[#FFF9F2]">
        {GROUPS.map(group => {
          const groupProjects = projects.filter(p => (p.groups || []).includes(group) && p.status !== 'Closed');
          const isEx = expandedGroups[group] || false;
          const hasTask = groupProjects.length > 0;
          return (
            <div key={group} className={`flex-shrink-0 w-full md:w-[24rem] flex flex-col rounded-[2.5rem] border-4 transition-all duration-300 shadow-sm ${hasTask ? 'bg-white border-orange-50 shadow-orange-100/50' : 'bg-emerald-50/10 border-emerald-50 border-dashed opacity-60'}`}>
              <div onClick={() => setExpandedGroups(p => ({ ...p, [group]: !p[group] }))} className="p-7 flex items-center justify-between cursor-pointer md:cursor-default rounded-[2.2rem]">
                <div className="flex items-center gap-4"><div className={`p-4 rounded-2xl shadow-sm transform -rotate-3 ${hasTask ? 'bg-orange-400' : 'bg-emerald-400'} text-white`}>{hasTask ? <Layers size={24}/> : <Coffee size={24}/>}</div><div><h2 className="font-black text-slate-700 text-xl leading-tight">{group}組</h2><p className="text-[11px] font-bold text-slate-400 mt-1">{hasTask ? `${groupProjects.length} 個專案` : '目前很清爽～'}</p></div></div>
                <div className="md:hidden">{isEx ? <ChevronDown size={28} className="text-slate-300"/> : <ChevronRight size={28} className="text-slate-300"/>}</div>
              </div>
              <div className={`${isEx ? 'block' : 'hidden'} md:block flex-1 p-6 pt-0 space-y-6`}>
                {groupProjects.map(p => (
                  <div key={p.id} className="bg-white rounded-[2.2rem] border-2 border-slate-50 shadow-xl shadow-slate-100/50 overflow-hidden hover:border-orange-200 transition-all active:scale-[0.99]">
                    <div className="p-6 bg-orange-50/20 border-b border-orange-50/50 relative">
                      <div className="flex justify-between items-start mb-3"><h3 className="font-black text-slate-700 text-lg leading-tight pr-4">{p.name}</h3><button onClick={(e)=>{e.stopPropagation(); setCurrentProject(p); setShowCommentModal(true);}} className="absolute top-4 right-4 text-slate-400 hover:text-orange-500 transition-colors bg-white p-2 rounded-xl shadow-sm border border-slate-100"><div className="relative"><MessageSquare size={20} />{(p.comments?.length > 0) && <span className="absolute -top-2 -right-2 bg-rose-500 text-white text-[9px] w-4 h-4 flex items-center justify-center rounded-full border-2 border-white">{p.comments.length}</span>}</div></button></div>
                      <div className="flex items-center gap-4 mt-2"><span className="text-[11px] bg-white border-2 border-orange-100 px-4 py-1.5 rounded-full font-black text-orange-500 shadow-sm">{p.owner}</span><div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden shadow-inner"><div className="h-full bg-gradient-to-r from-orange-400 to-rose-400 rounded-full" style={{width: `${calcProg(p.tasks)}%`}}></div></div></div>
                      <div className="mt-3 flex items-center gap-2 text-[10px] font-bold text-slate-400 bg-white/60 p-2 rounded-lg w-fit"><CalendarDays size={12}/><span>{p.startDate} ~ {p.endDate}</span></div>
                    </div>
                    <div className="p-4 space-y-2">{(p.tasks || []).map(t => (<div key={t.id} className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors"><button onClick={()=>handleToggle(p.id, t.id)} className={`mt-0.5 transition-transform active:scale-75 ${t.completed?'text-emerald-400':'text-slate-200 hover:text-orange-300'}`}>{t.completed?<CheckCircle2 size={24} fill="currentColor" className="text-emerald-50"/>:<div className="w-6 h-6 border-[3px] border-current rounded-full shadow-sm"/>}</button><div className="flex-1 min-w-0"><div className="flex flex-col gap-2"><p className={`text-base font-black leading-tight ${t.completed?'text-slate-300 line-through decoration-2':'text-slate-700'}`}>{t.text}</p><div className="flex items-center gap-3">{renderDeadlineBadge(t.deadline, t.completed)}</div></div></div></div>))}</div>
                    <button onClick={()=>{setCurrentProject(p); setQuickTask({text:'',deadline:'',owner:''}); setShowQuickModal(true)}} className="w-full py-5 text-sm font-black text-orange-500 bg-orange-50/10 border-t-2 border-dashed border-orange-100 hover:bg-orange-50 transition-colors flex items-center justify-center gap-2 tracking-widest uppercase">＋ 幫忙追加任務</button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* 前台 - 新增專案 Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-[3.5rem] shadow-2xl overflow-hidden border-8 border-orange-50 flex flex-col max-h-[90vh]">
            <div className="p-8 bg-orange-50/50 border-b-2 border-orange-100 flex justify-between items-center"><div className="flex items-center gap-3"><div className="bg-white p-3 rounded-2xl shadow-sm text-orange-500"><Plus size={28} strokeWidth={3}/></div><h3 className="font-black text-2xl text-slate-700">新專案啟動囉！</h3></div><button onClick={()=>setShowAddModal(false)} className="bg-white p-3 rounded-full shadow-md text-slate-300 hover:text-slate-500 transition-colors font-bold">✕</button></div>
            <div className="p-8 overflow-y-auto space-y-7 scrollbar-hide">
              <div className="space-y-4">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">專案名稱 & 負責人</p>
                <input className="w-full p-5 border-2 border-slate-100 rounded-[1.8rem] font-black text-lg focus:ring-4 focus:ring-orange-200 outline-none text-slate-700 bg-white" placeholder="專案名稱 (例: 1月慶生會)" value={newProject.name} onChange={e=>setNewProject({...newProject, name:e.target.value})}/>
                <input className="w-full p-5 border-2 border-slate-100 rounded-[1.8rem] font-black text-lg focus:ring-4 focus:ring-orange-200 outline-none text-slate-700 bg-white" placeholder="負責人姓名" value={newProject.owner} onChange={e=>setNewProject({...newProject, owner:e.target.value})}/>
              </div>
              <div className="bg-orange-50 p-6 rounded-[2rem] border-2 border-orange-100">
                    <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3"><div className="bg-white p-2 rounded-xl text-orange-500 shadow-sm"><Repeat size={20}/></div><div><p className="font-black text-orange-700 text-sm">啟用週期循環</p><p className="text-[10px] text-orange-400 font-bold">自動產生下期並填寫日期</p></div></div><input type="checkbox" className="w-6 h-6 accent-orange-500" checked={newProject.isRecurring} onChange={e=>setNewProject({...newProject, isRecurring: e.target.checked})}/></div>
                    {newProject.isRecurring && (
                        <div className="bg-white p-4 rounded-2xl space-y-4 animate-fade-in-up">
                            <div className="flex items-center gap-2 justify-center"><span className="text-xs font-black text-slate-400">頻率</span><select className="p-2 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 bg-white" value={newProject.cycleConfig?.frequency} onChange={e=>setNewProject({...newProject, cycleConfig: {...newProject.cycleConfig, frequency: e.target.value}})}><option value="1">每月</option><option value="3">每季 (3個月)</option><option value="6">每半年 (6個月)</option><option value="12">每年</option></select></div>
                            <div className="flex items-center gap-2 justify-center flex-wrap"><span className="text-sm font-bold text-slate-600">從</span><input type="number" min="1" max="31" className="w-16 p-2 border border-slate-200 rounded-xl text-center font-black text-slate-700" value={newProject.cycleConfig?.startDay || 1} onChange={e=>setNewProject({...newProject, cycleConfig: {...newProject.cycleConfig, startDay: e.target.value}})}/><span className="text-sm font-bold text-slate-600">日，至</span><select className="p-2 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 bg-white" value={newProject.cycleConfig?.isCrossMonth ? 'next' : 'current'} onChange={e=>setNewProject({...newProject, cycleConfig: {...newProject.cycleConfig, isCrossMonth: e.target.value === 'next'}})}><option value="current">當期</option><option value="next">跨月/跨期</option></select><input type="number" min="1" max="31" className="w-16 p-2 border border-slate-200 rounded-xl text-center font-black text-slate-700" value={newProject.cycleConfig?.endDay || 30} onChange={e=>setNewProject({...newProject, cycleConfig: {...newProject.cycleConfig, endDay: e.target.value}})}/><span className="text-sm font-bold text-slate-600">日</span></div>
                            <p className="text-[10px] text-center text-orange-400 font-bold">* 日期會自動填入下方欄位喔！</p>
                        </div>
                    )}
              </div>
              <div className="flex gap-4"><div className="flex-1 space-y-1"><p className="text-[10px] font-black text-slate-400 uppercase ml-2">開始日期</p><input type="date" className="w-full p-4 border-2 border-slate-100 rounded-[1.8rem] font-bold text-slate-700 bg-white" value={newProject.startDate} onChange={e=>setNewProject({...newProject, startDate:e.target.value})}/></div><div className="flex-1 space-y-1"><p className="text-[10px] font-black text-slate-400 uppercase ml-2">結束日期</p><input type="date" className="w-full p-4 border-2 border-slate-100 rounded-[1.8rem] font-bold text-slate-700 bg-white" value={newProject.endDate} onChange={e=>setNewProject({...newProject, endDate:e.target.value})}/></div></div>
              <div className="bg-slate-50 p-8 rounded-[2.5rem] space-y-5"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">哪些組別參與呢？</p><div className="flex flex-wrap gap-2.5">{GROUPS.map(g => (<button key={g} onClick={()=>{const c = newProject.groups||[]; setNewProject({...newProject, groups: c.includes(g)?c.filter(x=>x!==g):[...c, g]})}} className={`px-6 py-3 rounded-2xl text-sm font-black border-4 transition-all ${newProject.groups?.includes(g)?'bg-orange-500 text-white border-orange-200 shadow-lg scale-105':'bg-white text-slate-400 border-slate-100'}`}>{g}</button>))}</div></div>
              <div className="border-t-4 border-dashed border-slate-100 pt-7 space-y-5 pb-4"><div className="flex gap-2.5"><input className="flex-1 p-5 border border-slate-200 rounded-[1.5rem] outline-none font-black text-base text-slate-700 bg-white" placeholder="新增細項任務..." value={newTaskInput.text} onChange={e=>setNewTaskInput({...newTaskInput, text:e.target.value})}/><input type="date" className="w-40 p-5 border border-slate-200 rounded-[1.5rem] outline-none font-black text-[11px] text-slate-700 bg-white" value={newTaskInput.deadline} onChange={e=>setNewTaskInput({...newTaskInput, deadline:e.target.value})}/><button onClick={()=>{if(!newTaskInput.text)return; setNewProject({...newProject, tasks:[...(newProject.tasks||[]), {id:Date.now(), ...newTaskInput, completed:false}]}); setNewTaskInput({text:'',deadline:''})}} className="bg-slate-800 text-white px-6 rounded-[1.5rem] shadow-lg active:scale-90 transition-transform"><Plus size={28}/></button></div><div className="space-y-3">{(newProject.tasks||[]).map((t,i)=>(<div key={i} className="flex justify-between items-center bg-white p-5 rounded-2xl border-2 border-slate-50 shadow-sm"><span className="font-black text-slate-600 text-base flex items-center gap-4"><span className="w-8 h-8 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center text-xs">{i+1}</span>{t.text}</span><button onClick={()=>setNewProject({...newProject, tasks: newProject.tasks.filter((_,x)=>x!==i)})} className="text-rose-400 p-2 hover:bg-rose-50 rounded-xl">✕</button></div>))}</div></div>
            </div>
            <div className="p-8 bg-white border-t-2 border-slate-50"><button onClick={async()=>{if(!newProject.name)return; await supabase.from('projects').insert([{data:{...newProject,id:Date.now()}}]); setShowAddModal(false); fetchProjects();}} className="w-full bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 text-white font-black py-6 rounded-[2rem] shadow-xl shadow-orange-100 active:scale-95 transition-transform text-xl">準備好了，發布任務！ ✨</button></div>
          </div>
        </div>
      )}

      {showQuickModal && (<div className="fixed inset-0 bg-slate-900/70 backdrop-blur-lg z-50 flex items-center justify-center p-6"><div className="bg-white w-full max-w-md rounded-[3.5rem] p-10 space-y-10 shadow-2xl border-8 border-orange-50 relative overflow-hidden"><h3 className="font-black text-3xl text-slate-700 tracking-tighter text-center">追加一個小幫手</h3><div className="space-y-6"><input autoFocus className="w-full p-6 border-2 border-slate-100 rounded-[1.8rem] outline-none focus:ring-4 focus:ring-orange-200 font-black text-xl transition-all text-slate-700 bg-white" placeholder="要做什麼呢？" value={quickTask.text} onChange={e=>setQuickTask({...quickTask, text:e.target.value})}/><input type="date" className="w-full p-6 border-2 border-slate-100 rounded-[1.8rem] outline-none focus:ring-4 focus:ring-orange-200 font-black text-lg transition-all text-slate-700 bg-white" value={quickTask.deadline} onChange={e=>setQuickTask({...quickTask, deadline:e.target.value})}/><div className="flex flex-col gap-4 pt-6"><button onClick={addQuickTask} className="w-full bg-gradient-to-r from-orange-400 to-amber-500 text-white font-black py-6 rounded-[2rem] shadow-xl shadow-orange-100 active:scale-95 transition-all text-xl">確認追加任務</button><button onClick={()=>setShowQuickModal(false)} className="w-full text-slate-400 font-black py-2 hover:text-slate-600 transition-colors uppercase tracking-widest text-sm">先不要，按錯了</button></div></div></div></div>)}
      {showCommentModal && currentProject && (<div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center"><div className="bg-white w-full md:max-w-md h-[80vh] md:h-[600px] md:rounded-[2.5rem] rounded-t-[2.5rem] flex flex-col shadow-2xl overflow-hidden relative animate-fade-in-up"><div className="bg-orange-50 p-5 flex justify-between items-center border-b border-orange-100"><div><h3 className="font-black text-slate-700 text-lg">{currentProject.name}</h3><p className="text-xs text-orange-500 font-bold">專案備忘錄與討論</p></div><button onClick={()=>setShowCommentModal(false)} className="bg-white p-2 rounded-full text-slate-400 hover:text-slate-600"><XCircle size={24}/></button></div><div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">{(currentProject.comments && currentProject.comments.length > 0) ? (currentProject.comments.map((msg, idx) => (<div key={idx} className="flex flex-col gap-1 items-start"><div className="flex items-baseline gap-2 ml-1"><span className="text-[10px] font-black text-slate-500 bg-slate-200 px-1.5 py-0.5 rounded">{msg.user}</span><span className="text-[9px] text-slate-300">{msg.time}</span></div><div className="bg-white p-3 px-4 rounded-2xl rounded-tl-none text-slate-700 font-medium text-sm shadow-sm border border-slate-100 max-w-[90%] break-words">{msg.text}</div></div>))) : (<div className="h-full flex flex-col items-center justify-center text-slate-300 gap-2 opacity-60"><MessageSquare size={48} className="text-slate-200"/><p className="font-bold text-xs">還沒有備註，來寫第一則吧！</p></div>)}<div ref={messagesEndRef} /></div><div className="p-4 bg-white border-t border-slate-100 flex gap-2"><input className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none text-slate-700 focus:border-orange-300 transition-colors text-sm font-bold" placeholder="輸入備註或留言..." value={commentInput} onChange={(e)=>setCommentInput(e.target.value)} onKeyPress={(e)=>e.key === 'Enter' && handleAddComment()}/><button onClick={handleAddComment} className="bg-orange-500 text-white p-3 rounded-2xl hover:bg-orange-600 active:scale-95 transition-all shadow-lg shadow-orange-100"><Send size={20} /></button></div></div></div>)}

      <style>{`
        input, textarea, select { color: #1a1a1a !important; background-color: #ffffff !important; }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        .animate-fade-in-up { animation: fadeInUp 0.3s ease-out; }
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
}

// ==========================================
// 2. 管理後台 (完整修復版)
// ==========================================
function AdminDashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [inputPassword, setInputPassword] = useState("");
  const [projects, setProjects] = useState([]);
  
  const [formData, setFormData] = useState({ 
    name: '', owner: '', startDate: '', endDate: '', 
    isRecurring: false, 
    cycleConfig: { frequency: 1, startDay: 1, endDay: 30, isCrossMonth: false }, 
    groups: [], tasks: [], status: 'Active' 
  });
  
  const [nextCycleData, setNextCycleData] = useState(null);
  const [newTaskInput, setNewTaskInput] = useState({ text: '', deadline: '' });
  const [showModal, setShowModal] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showRecurConfirm, setShowRecurConfirm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const navigate = useNavigate();

  useEffect(() => { if(isAuthenticated) fetchProjects(); }, [isAuthenticated]);

  // 後台日期自動連動，但【編輯模式不連動】，避免蓋掉舊資料
  useEffect(() => {
    if (showModal && formData.isRecurring && formData.cycleConfig && !isEditing) {
        const dates = calculateCycleDates(formData.cycleConfig, new Date(), false);
        setFormData(prev => ({ ...prev, startDate: dates.startDate, endDate: dates.endDate }));
    }
  }, [formData.isRecurring, formData.cycleConfig.frequency, formData.cycleConfig.startDay, formData.cycleConfig.endDay, formData.cycleConfig.isCrossMonth, showModal, isEditing]);

  const fetchProjects = async () => {
    const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
    if (data) setProjects(data.map(d => ({ ...d.data, db_id: d.id })));
  };

  const handleSave = async () => {
    if (!formData.name) return;
    const cleanData = { ...formData, groups: formData.groups || [], tasks: formData.tasks || [] };
    if (isEditing) await supabase.from('projects').update({ data: cleanData }).eq('id', editingId);
    else await supabase.from('projects').insert([{ data: cleanData }]);
    setShowModal(false); fetchProjects();
  };

  const handleEditClick = (project) => {
    setIsEditing(true);
    setEditingId(project.db_id);
    // 防呆：確保 cycleConfig 存在，避免舊資料報錯
    setFormData({
        ...project,
        cycleConfig: project.cycleConfig || { frequency: 1, startDay: 1, endDay: 30, isCrossMonth: false }
    });
    setShowModal(true);
  };

  const handleCloseProject = async (project) => {
    if (project.isRecurring) {
        const smartName = generateSmartName(project.name);
        const dates = project.cycleConfig ? calculateCycleDates(project.cycleConfig, new Date(), true) : { startDate: '', endDate: '' };
        setNextCycleData({
            prevId: project.db_id, prevData: project,
            newName: smartName, newStartDate: dates.startDate, newEndDate: dates.endDate,
            owner: project.owner, groups: project.groups, cycleConfig: project.cycleConfig
        });
        setShowRecurConfirm(true);
    } else {
        if(!confirm(`確定要將「${project.name}」結案嗎？`)) return;
        await closeProjectAction(project.db_id, project);
    }
  };

  const closeProjectAction = async (dbId, projectData) => {
    const closeDate = new Date().toISOString().split('T')[0];
    await supabase.from('projects').update({ data: { ...projectData, status: 'Closed', actual_end_date: closeDate } }).eq('id', dbId);
    fetchProjects();
  };

  const confirmNextCycle = async () => {
    if (!nextCycleData) return;
    await closeProjectAction(nextCycleData.prevId, nextCycleData.prevData);
    const newProjectData = {
        id: Date.now(), name: nextCycleData.newName, owner: nextCycleData.owner,
        startDate: nextCycleData.newStartDate, endDate: nextCycleData.newEndDate,
        isRecurring: true, cycleConfig: nextCycleData.cycleConfig, groups: nextCycleData.groups,
        tasks: [], status: 'Active'
    };
    await supabase.from('projects').insert([{ data: newProjectData }]);
    setShowRecurConfirm(false); setNextCycleData(null); fetchProjects();
    alert(`已結案舊專案，並自動啟動：${newProjectData.name}！`);
  };

  if (!isAuthenticated) return (<div className="h-screen w-full bg-slate-100 flex items-center justify-center p-4"><div className="bg-white p-10 rounded-[3rem] shadow-xl w-full max-w-sm border-8 border-white"><h2 className="text-2xl font-black text-center mb-8 text-slate-700">管理後台登入</h2><input type="password" value={inputPassword} onChange={e=>setInputPassword(e.target.value)} onKeyDown={e=>e.key==='Enter'&&inputPassword==='520322413'&&setIsAuthenticated(true)} placeholder="請輸入密碼" className="w-full p-5 border-2 border-slate-100 rounded-[1.5rem] mb-6 outline-none focus:border-emerald-500 font-bold text-center text-slate-700 bg-white"/><button onClick={()=>{if(inputPassword==='520322413')setIsAuthenticated(true);else alert("哎呀！密碼不對喔～")}} className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black py-5 rounded-[1.5rem] shadow-lg active:scale-95 transition-all text-lg">解鎖進入</button></div></div>);

  return (
    <div className="h-screen w-full bg-[#F0FDF4] flex flex-col overflow-hidden font-sans">
      <div className="p-4 bg-white border-b-8 border-emerald-50 flex justify-between items-center shrink-0 shadow-sm"><div className="flex items-center gap-3"><div className="bg-emerald-500 p-2.5 rounded-2xl text-white shadow-lg shadow-emerald-100 rotate-3"><ShieldCheck size={24}/></div><div><h1 className="font-black text-slate-700 text-xl tracking-tight">園務決策中心</h1><p className="text-[10px] text-emerald-500 font-black uppercase">Admin Dashboard</p></div></div><div className="flex gap-3"><button onClick={() => setShowReport(true)} className="bg-blue-500 text-white px-5 py-2.5 rounded-2xl font-black text-sm shadow-md hover:bg-blue-600 transition-all"><Printer size={16} className="inline mr-1"/> 月報表核章</button><button onClick={()=>{setIsEditing(false); setFormData({name:'',owner:'',groups:[],tasks:[], status: 'Active', isRecurring: false, cycleConfig: {frequency:1, startDay:1, endDay:30, isCrossMonth:false}}); setShowModal(true)}} className="bg-emerald-500 text-white px-5 py-2.5 rounded-2xl font-black text-sm shadow-md hover:bg-emerald-600 transition-all">＋ 新增專案</button><button onClick={()=>navigate('/')} className="px-5 py-2.5 bg-slate-100 rounded-2xl text-slate-400 font-black text-sm">回前台</button></div></div>
      <div className="flex-1 overflow-x-auto p-4 md:p-8 flex flex-col md:flex-row gap-6 bg-[#F0FDF4]">{GROUPS.map(group => (<div key={group} className="w-full md:w-80 flex-shrink-0 bg-white/70 rounded-[2.5rem] border-2 border-emerald-100 p-5 flex flex-col shadow-inner"><h2 className="text-emerald-600 font-black mb-4 flex items-center gap-2 px-4 py-2 bg-emerald-100/50 rounded-full w-fit text-sm"><Layers size={16}/> {group}組專案</h2><div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-hide">{projects.filter(p => (p.groups || []).includes(group)).map(p => (<div key={p.id} className={`p-5 rounded-[1.8rem] border shadow-sm relative group hover:shadow-md transition-all ${p.status === 'Closed' ? 'bg-slate-50 border-slate-200 opacity-70' : 'bg-white border-slate-100'}`}>{p.status === 'Closed' && <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 opacity-20"><Archive size={80} className="text-slate-800 rotate-12"/></div>}<div className="flex justify-between items-start mb-2 gap-2"><h3 className="font-black text-slate-700 text-base truncate">{p.name}</h3><div className="flex gap-2 shrink-0 z-20">{p.status !== 'Closed' ? (<><button title={p.isRecurring ? "結案並產生下一期" : "結案"} onClick={()=>handleCloseProject(p)} className={`text-white p-1.5 rounded-lg text-[10px] font-bold px-2 transition-colors ${p.isRecurring ? 'bg-purple-500 hover:bg-purple-600' : 'bg-slate-800 hover:bg-black'}`}>{p.isRecurring ? <Repeat size={14}/> : '結案'}</button><button onClick={()=>handleEditClick(p)} className="text-blue-400 hover:text-blue-600 bg-blue-50 p-1.5 rounded-lg transition-colors"><Edit2 size={16}/></button><button onClick={async()=>{if(confirm('確定要刪除這個專案嗎？')){await supabase.from('projects').delete().eq('id', p.db_id); fetchProjects();}}} className="text-rose-400 hover:text-rose-600 bg-rose-50 p-1.5 rounded-lg transition-colors"><Trash2 size={16}/></button></>) : (<span className="text-[10px] font-black bg-slate-200 text-slate-500 px-2 py-1 rounded">已結案</span>)}</div></div><div className="flex items-center gap-2 mb-3"><span className="text-[10px] font-black text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full">{p.owner}</span>{p.isRecurring && <span className="flex items-center gap-1 text-[9px] text-purple-500 font-bold bg-purple-50 px-2 py-0.5 rounded-full"><Repeat size={10}/> 循環</span>}</div><div className="mb-2 text-[10px] font-bold text-slate-400 bg-slate-50/50 p-1 rounded w-fit flex gap-1"><CalendarDays size={12}/>{p.startDate} ~ {p.endDate}</div><div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner"><div className={`h-full rounded-full transition-all duration-1000 ${p.status==='Closed'?'bg-slate-400':'bg-emerald-400'}`} style={{width: `${calcProg(p.tasks)}%`}}></div></div><p className={`text-[10px] font-black mt-1.5 text-right ${p.status==='Closed'?'text-slate-400':'text-emerald-500'}`}>{calcProg(p.tasks)}% 已完成</p></div>))}</div></div>))}</div>

      {/* 🔴 月報表 Modal */}
      {showReport && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl rounded-[3rem] p-10 max-h-[90vh] overflow-y-auto border-8 border-white">
            <div className="flex justify-between items-center mb-10"><h2 className="text-3xl font-black text-slate-800 flex items-center gap-3"><Printer className="text-blue-500"/> 月報表核章系統</h2><button onClick={()=>setShowReport(false)} className="bg-slate-100 p-3 rounded-full text-slate-400 font-bold">✕</button></div>
            <table className="w-full border-collapse mb-12 text-sm text-left">
              <thead><tr className="border-b-4 border-slate-800 text-slate-500 uppercase tracking-widest"><th className="py-5 pl-4">專案項目</th><th>負責人</th><th className="text-center">目前進度</th></tr></thead>
              <tbody>{projects.filter(p=>p.status!=='Closed').map((p,i)=>(<tr key={i} className="border-b-2 border-slate-50 hover:bg-slate-50 transition-colors"><td className="py-5 pl-4 font-black text-slate-700">{p.name}</td><td className="font-bold text-slate-500">{p.owner}</td><td className="text-center font-black text-emerald-600 text-lg">{calcProg(p.tasks)}%</td></tr>))}</tbody>
            </table>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mt-12 text-center text-xs font-black text-slate-400">{['人事組長','教務組長','保育組長','園長簽核'].map(title => (<div key={title} className="space-y-16 p-4 border-2 border-dashed border-slate-100 rounded-[2rem]"><div>{title}</div><div className="border-t-2 border-slate-200 w-2/3 mx-auto"></div></div>))}</div>
          </div>
        </div>
      )}

      {/* 循環專案確認 Modal */}
      {showRecurConfirm && nextCycleData && (
        <div className="fixed inset-0 bg-purple-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
           <div className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl border-8 border-purple-50 animate-fade-in-up">
              <div className="text-center mb-6"><div className="bg-purple-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 text-purple-600"><Repeat size={32}/></div><h3 className="text-2xl font-black text-slate-700">準備啟動下一期！</h3><p className="text-slate-400 text-sm font-bold">系統已自動幫您運算好囉 ✨</p></div>
              <div className="space-y-4 bg-slate-50 p-6 rounded-[2rem] mb-6">
                 <div><label className="text-[10px] font-black text-purple-400 uppercase ml-2">下一期名稱 (自動產生)</label><input className="w-full p-4 border border-purple-100 rounded-2xl font-black text-lg text-slate-700 outline-none focus:border-purple-300" value={nextCycleData.newName} onChange={e => setNextCycleData({...nextCycleData, newName: e.target.value})} /></div>
                 <div className="flex gap-4">
                    <div className="flex-1"><label className="text-[10px] font-black text-slate-400 uppercase ml-2">開始日期</label><input type="date" className="w-full p-3 bg-white border border-slate-200 rounded-xl font-bold text-slate-700" value={nextCycleData.newStartDate} onChange={e => setNextCycleData({...nextCycleData, newStartDate: e.target.value})}/></div>
                    <div className="flex-1"><label className="text-[10px] font-black text-slate-400 uppercase ml-2">結束日期</label><input type="date" className="w-full p-3 bg-white border border-slate-200 rounded-xl font-bold text-slate-700" value={nextCycleData.newEndDate} onChange={e => setNextCycleData({...nextCycleData, newEndDate: e.target.value})}/></div>
                 </div>
              </div>
              <div className="flex flex-col gap-3"><button onClick={confirmNextCycle} className="w-full bg-purple-500 text-white font-black py-4 rounded-[1.8rem] shadow-xl shadow-purple-200 active:scale-95 transition-all text-lg">確認並發布 (舊案結案)</button><button onClick={()=>{if(confirm('確定只結案，不產生下一期嗎？')) {closeProjectAction(nextCycleData.prevId, nextCycleData.prevData); setShowRecurConfirm(false);}}} className="text-slate-400 font-bold text-sm py-2">僅結案，不產生新專案</button><button onClick={()=>setShowRecurConfirm(false)} className="text-slate-300 text-xs font-bold">取消操作</button></div>
           </div>
        </div>
      )}

      {/* 🔴 新增/修改 Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-emerald-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-[3.5rem] p-8 shadow-2xl border-8 border-emerald-50 flex flex-col max-h-[90vh]">
             <div className="overflow-y-auto space-y-6 px-1 scrollbar-hide flex-1 p-2">
                 <div className="space-y-4">
                    <p className="text-[10px] font-black text-emerald-300 uppercase tracking-widest ml-2">專案名稱 & 負責人</p>
                    <input className="w-full p-5 border border-slate-200 rounded-[1.5rem] outline-none focus:ring-4 focus:ring-emerald-200 font-black text-lg text-slate-700 bg-white" placeholder="例如：1月慶生會" value={formData.name} onChange={e=>setFormData({...formData, name:e.target.value})}/>
                    <input className="w-full p-5 border border-slate-200 rounded-[1.5rem] outline-none focus:ring-4 focus:ring-emerald-200 font-black text-lg text-slate-700 bg-white" value={formData.owner} onChange={e=>setFormData({...formData, owner:e.target.value})}/>
                 </div>
                 
                 <div className="bg-purple-50 p-6 rounded-[2rem] border-2 border-purple-100">
                    <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3"><div className="bg-white p-2 rounded-xl text-purple-500 shadow-sm"><Repeat size={20}/></div><div><p className="font-black text-purple-700 text-sm">啟用週期循環</p><p className="text-[10px] text-purple-400 font-bold">自動填寫日期</p></div></div><input type="checkbox" className="w-6 h-6 accent-purple-500" checked={formData.isRecurring} onChange={e=>setFormData({...formData, isRecurring: e.target.checked})}/></div>
                    {formData.isRecurring && (
                        <div className="bg-white p-4 rounded-2xl space-y-4 animate-fade-in">
                            <div className="flex items-center gap-2 justify-center"><span className="text-xs font-black text-slate-400">頻率</span><select className="p-2 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 bg-white" value={formData.cycleConfig?.frequency} onChange={e=>setFormData({...formData, cycleConfig: {...formData.cycleConfig, frequency: e.target.value}})}><option value="1">每月</option><option value="3">每季 (3個月)</option><option value="6">每半年 (6個月)</option><option value="12">每年</option></select></div>
                            <div className="flex items-center gap-2 justify-center flex-wrap"><span className="text-sm font-bold text-slate-600">從</span><input type="number" min="1" max="31" className="w-16 p-2 border border-slate-200 rounded-xl text-center font-black text-slate-700" value={formData.cycleConfig?.startDay || 1} onChange={e=>setFormData({...formData, cycleConfig: {...formData.cycleConfig, startDay: e.target.value}})}/><span className="text-sm font-bold text-slate-600">日，至</span><select className="p-2 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 bg-white" value={formData.cycleConfig?.isCrossMonth ? 'next' : 'current'} onChange={e=>setFormData({...formData, cycleConfig: {...formData.cycleConfig, isCrossMonth: e.target.value === 'next'}})}><option value="current">當期</option><option value="next">跨月/跨期</option></select><input type="number" min="1" max="31" className="w-16 p-2 border border-slate-200 rounded-xl text-center font-black text-slate-700" value={formData.cycleConfig?.endDay || 30} onChange={e=>setFormData({...formData, cycleConfig: {...formData.cycleConfig, endDay: e.target.value}})}/><span className="text-sm font-bold text-slate-600">日</span></div>
                        </div>
                    )}
                 </div>

                 <div className="flex gap-4"><div className="flex-1 space-y-1"><p className="text-[10px] font-black text-emerald-300 uppercase ml-2">開始日期</p><input type="date" className="w-full p-4 border-2 border-slate-100 rounded-[1.8rem] font-bold text-slate-700 bg-white" value={formData.startDate} onChange={e=>setFormData({...formData, startDate:e.target.value})}/></div><div className="flex-1 space-y-1"><p className="text-[10px] font-black text-emerald-300 uppercase ml-2">結束日期</p><input type="date" className="w-full p-4 border-2 border-slate-100 rounded-[1.8rem] font-bold text-slate-700 bg-white" value={formData.endDate} onChange={e=>setFormData({...formData, endDate:e.target.value})}/></div></div>
                 <div className="bg-slate-50 p-6 rounded-[2rem] space-y-4"><p className="text-[10px] font-black text-emerald-300 uppercase tracking-widest ml-2">負責組別</p><div className="flex flex-wrap gap-2.5">{GROUPS.map(g => (<button key={g} onClick={()=>{const c = formData.groups||[]; setFormData({...formData, groups: c.includes(g)?c.filter(x=>x!==g):[...c, g]})}} className={`px-4 py-2 rounded-xl text-xs font-black border-2 transition-all ${formData.groups?.includes(g)?'bg-emerald-500 text-white border-emerald-200 shadow-md':'bg-white text-slate-400 border-slate-100'}`}>{g}</button>))}</div></div>
                 <div className="border-t-4 border-dashed border-slate-100 pt-6 space-y-4"><div className="flex gap-2"><input className="flex-1 p-4 border border-slate-200 rounded-[1.5rem] outline-none font-black text-sm text-slate-700 bg-white" placeholder="子任務內容" value={newTaskInput.text} onChange={e=>setNewTaskInput({...newTaskInput, text:e.target.value})}/><input type="date" className="p-4 border border-slate-200 rounded-[1.5rem] font-black text-[11px] text-slate-700 bg-white" value={newTaskInput.deadline} onChange={e=>setNewTaskInput({...newTaskInput, deadline:e.target.value})}/><button onClick={()=>{if(!newTaskInput.text)return; setFormData({...formData, tasks:[...(formData.tasks||[]), {id:Date.now(), ...newTaskInput, completed:false}]}); setNewTaskInput({text:'',deadline:''})}} className="bg-slate-800 text-white px-5 rounded-[1.5rem] shadow-lg active:scale-90 transition-transform"><Plus size={24}/></button></div><div className="space-y-3">{(formData.tasks||[]).map((t,i)=>(<div key={i} className="flex justify-between items-center bg-white p-4 rounded-2xl border-2 border-slate-50 shadow-sm"><span className="font-black text-slate-600 text-sm flex items-center gap-3"><span className="w-6 h-6 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center text-[10px]">{i+1}</span>{t.text}</span><button onClick={()=>setFormData({...formData, tasks: formData.tasks.filter((_,x)=>x!==i)})} className="text-rose-400 p-2 hover:bg-rose-50 rounded-xl transition-colors font-bold">✕</button></div>))}</div></div>
             </div>
             <div className="pt-6 space-y-3"><button onClick={handleSave} className="w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white font-black py-5 rounded-[2rem] shadow-xl shadow-emerald-100 active:scale-95 transition-all text-lg">確認並儲存變更 ✨</button><button onClick={()=>setShowModal(false)} className="w-full text-slate-300 font-black py-2 hover:text-slate-400 transition-colors uppercase tracking-widest text-xs">取消</button></div>
          </div>
        </div>
      )}
    </div>
  );
}