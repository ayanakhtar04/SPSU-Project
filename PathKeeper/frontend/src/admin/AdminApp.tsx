import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useDarkMode } from '../theme/DarkModeContext';
import { Box, Button, Chip, Divider, IconButton, Avatar, Typography, Stack, Paper, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, CircularProgress, Snackbar, Alert, Skeleton } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsIcon from '@mui/icons-material/Settings';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard';
import GroupIcon from '@mui/icons-material/Group';
import PersonIcon from '@mui/icons-material/Person';
import ColorLensIcon from '@mui/icons-material/ColorLens';
import StatCard from '../components/StatCard';
import { listUsers, createUser, deleteUser, resetUserPassword, AdminUser } from './userApi';
import { fetchAuditLogs, AuditLogEntry } from './auditApi';
import AddIcon from '@mui/icons-material/Add';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../auth/AuthContext';
import { API, API_BASE } from '../api';
import ApiStatus from '../components/ApiStatus';
import PageTransition from '../components/PageTransition';
import StudentProfileDrawer from './StudentProfileDrawer';
// Inline admin pages (reuse existing generic pages so redirect logic does not force user out of /admin)
import Notifications from '../pages/Notifications';
import StudentImport from '../pages/StudentImport';

interface AdminStudent {
  id: string;
  name: string;
  email: string;
  studentCode?: string;
  program?: string | null;
  year?: number | null;
  mentorId?: string | null;
}

// --- Small reusable components ---

// --- Pages ---
type AdminCounts = {
  totalUsers: number;
  admins: number;
  mentors: number;
  counselors: number;
};

const DashboardPage: React.FC<{
  students: AdminStudent[];
  counts: AdminCounts;
  onExport: () => void;
  exporting: boolean;
  onGo: (page: 'students' | 'mentors' | 'counselors' | 'users' | 'overview') => void;
}> = ({ students, counts, onExport, exporting, onGo }) => {
  const unassigned = students.filter((s) => !s.mentorId).length;
  return (
    <Stack spacing={4}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} spacing={2}>
        <Typography variant="h4" fontWeight={700}>
          Admin Dashboard
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} disabled={exporting} onClick={onExport}>
          {exporting ? 'Exporting…' : 'Export Students'}
        </Button>
      </Stack>

      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,1fr)', lg: 'repeat(4,1fr)' } }}>
        <StatCard title="Students" value={students.length} change="" icon={<GroupIcon fontSize="small" />} />
        <StatCard title="Unassigned" value={unassigned} change="" icon={<GroupIcon fontSize="small" />} />
        <StatCard title="Mentors" value={counts.mentors} change="" icon={<GroupIcon fontSize="small" />} />
        <StatCard title="Coordinators" value={counts.counselors} change="" icon={<GroupIcon fontSize="small" />} />
      </Box>

      <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
        <Typography variant="h6" fontWeight={700} mb={1}>
          Quick Links
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Common admin actions.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap">
          <Button variant="outlined" onClick={() => onGo('overview')}>Overview</Button>
          <Button variant="outlined" onClick={() => onGo('students')}>Manage Students</Button>
          <Button variant="outlined" onClick={() => onGo('mentors')}>Manage Mentor</Button>
          <Button variant="outlined" onClick={() => onGo('counselors')}>Manage Coordinator</Button>
          <Button variant="outlined" onClick={() => onGo('users')}>All Users</Button>
        </Stack>
      </Paper>
    </Stack>
  );
};

// Distinct Overview page focusing on operational status & recent activity (no risk analytics)
const OverviewPage: React.FC<{
  students: AdminStudent[];
  counts: AdminCounts;
  auditToken: string | undefined;
  onExport: () => void;
  exporting: boolean;
  onOpenStudent: (id: string) => void;
}> = ({ students, counts, auditToken, onExport, exporting, onOpenStudent }) => {
  const unassigned = students.filter((s) => !s.mentorId).length;
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  // Quick Action UI state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name:'', email:'' });
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthResult, setHealthResult] = useState<string | null>(null);
  // Toast notification state (fixed generic syntax)
  const [toast, setToast] = useState<{ msg:string; sev:'success'|'error'|'info'; } | null>(null);
  useEffect(() => {
    if (!auditToken) return;
    setLogsLoading(true);
    fetch(`${API_BASE.replace(/\/$/, '')}/audit?page=1&pageSize=10`, { headers: { Authorization: `Bearer ${auditToken}` } })
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Audit fetch failed')))
      .then(j => setLogs(j.logs || []))
      .catch(()=>{})
      .finally(()=> setLogsLoading(false));
  }, [auditToken]);
  const handleInvite = async () => {
    if (!auditToken) return;
    setInviteSubmitting(true);
    try {
      const res = await fetch(`${API_BASE.replace(/\/$/, '')}/users`, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${auditToken}` }, body: JSON.stringify({ name: inviteForm.name, email: inviteForm.email, role:'mentor', password: crypto.randomUUID().slice(0,12) }) });
      if (!res.ok) throw new Error('Invite failed');
      setToast({ msg:'Mentor invited', sev:'success' });
      setInviteOpen(false); setInviteForm({ name:'', email:'' });
    } catch(e:any) { setToast({ msg:e.message || 'Failed', sev:'error' }); }
    finally { setInviteSubmitting(false); }
  };
  const handleBulkUpload = async () => {
    if (!auditToken || !bulkFile) return;
    setBulkUploading(true);
    // Placeholder: just parse rows count and simulate
    try {
      const text = await bulkFile.text();
      const lines = text.split(/\r?\n/).filter(l=> l.trim());
      await new Promise(r=> setTimeout(r, 800));
      setToast({ msg:`Processed ${lines.length} rows (stub)`, sev:'info' });
      setBulkOpen(false); setBulkFile(null);
    } catch(e:any) { setToast({ msg:'Bulk import failed', sev:'error' }); }
    finally { setBulkUploading(false); }
  };
  const handleHealth = async () => {
    if (!auditToken) return;
    setHealthLoading(true); setHealthResult(null);
    try {
      const r = await fetch(`${API_BASE.replace(/\/$/, '')}/health`);
      const j = await r.json();
      setHealthResult(j.ok? 'Healthy' : 'Degraded');
      setToast({ msg:'Health checked', sev:'success' });
    } catch { setHealthResult('Error'); setToast({ msg:'Health check failed', sev:'error' }); }
    finally { setHealthLoading(false); }
  };
  return (
    <Stack spacing={4}>
      <Stack direction={{ xs:'column', md:'row' }} justifyContent="space-between" spacing={2} alignItems={{ xs:'flex-start', md:'center' }}>
        <Typography variant="h4" fontWeight={700}>Overview</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" startIcon={<AddIcon />} disabled={exporting} onClick={onExport}>{exporting? 'Exporting...':'Export Students'}</Button>
          <Button variant="outlined" onClick={()=> window.scrollTo({ top:0, behavior:'smooth'})}>Scroll Top</Button>
        </Stack>
      </Stack>
      <Box sx={{ display:'grid', gap:3, gridTemplateColumns:{ xs:'1fr', lg:'repeat(3,1fr)' } }}>
        <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
          <Typography variant="h6" fontWeight={700} mb={1}>
            Accounts
          </Typography>
          <Stack spacing={1}>
            <Typography variant="body2">Total Users: {counts.totalUsers}</Typography>
            <Typography variant="body2">Admins: {counts.admins}</Typography>
            <Typography variant="body2">Mentors: {counts.mentors}</Typography>
            <Typography variant="body2">Coordinators: {counts.counselors}</Typography>
          </Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
          <Typography variant="h6" fontWeight={700} mb={1}>
            Students
          </Typography>
          <Stack spacing={1}>
            <Typography variant="body2">Total Students: {students.length}</Typography>
            <Typography variant="body2">Unassigned Students: {unassigned}</Typography>
          </Stack>
        </Paper>
        <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3, display: 'flex', flexDirection: 'column' }}>
          <Typography variant="h6" fontWeight={700} mb={1}>
            Recent Activity
          </Typography>
          <Stack spacing={1} sx={{ flex: 1 }}>
            {logsLoading && Array.from({ length: 6 }).map((_, i) => (
              <Stack key={i} direction="row" spacing={1} alignItems="center" sx={{ width: '100%' }}>
                <Skeleton variant="rounded" width={54} height={20} />
                <Skeleton variant="text" width={60} height={16} />
                <Skeleton variant="text" width="100%" height={16} />
              </Stack>
            ))}
            {!logsLoading && logs.length === 0 && <Typography variant="body2" color="text.secondary">No recent audit entries.</Typography>}
            {!logsLoading && logs.map((l) => (
              <Stack key={l.id} direction="row" spacing={1} alignItems="center" sx={{ fontSize: 12 }}>
                <Chip size="small" label={l.action} />
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleTimeString()}</Typography>
                <Typography variant="caption" sx={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.details || l.userId || l.actorId || '—'}</Typography>
              </Stack>
            ))}
          </Stack>
        </Paper>
      </Box>

      <Box sx={{ display:'grid', gap:3, gridTemplateColumns:{ xs:'1fr', lg:'2fr 1fr' } }}>
        <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
          <Typography variant="h6" fontWeight={700} mb={2}>Quick Actions</Typography>
          <Stack direction={{ xs:'column', sm:'row' }} spacing={2} flexWrap="wrap" alignItems="center">
            <Button variant="outlined" onClick={()=> setInviteOpen(true)}>Invite Mentor</Button>
            <Button variant="outlined" onClick={()=> setBulkOpen(true)}>Bulk Import</Button>
            <Button variant="outlined" onClick={()=> onExport()} disabled={exporting}>{exporting? 'Exporting...':'Export Students'}</Button>
            <Button variant="outlined" onClick={handleHealth} disabled={healthLoading} startIcon={healthLoading? <CircularProgress size={14} />: undefined}>System Health</Button>
            {healthResult && <Chip size="small" label={healthResult} color={healthResult==='Healthy'? 'success': (healthResult==='Error'?'error':'warning')} />}
          </Stack>
        </Paper>
        <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
          <Typography variant="h6" fontWeight={700} mb={1}>Summary</Typography>
          <Stack spacing={1}>
            <Typography variant="body2">Total Users: {counts.totalUsers}</Typography>
            <Typography variant="body2">Admins: {counts.admins}</Typography>
            <Typography variant="body2">Mentors: {counts.mentors}</Typography>
            <Typography variant="body2">Coordinators: {counts.counselors}</Typography>
            <Typography variant="body2">Students: {students.length}</Typography>
            <Typography variant="body2">Unassigned Students: {unassigned}</Typography>
          </Stack>
        </Paper>
      </Box>
      {/* Invite Mentor Dialog */}
      <Dialog open={inviteOpen} onClose={()=> setInviteOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Invite Mentor</DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:2 }}>
          <TextField label="Name" value={inviteForm.name} onChange={e=> setInviteForm(f=> ({ ...f, name: e.target.value }))} fullWidth />
          <TextField label="Email" type="email" value={inviteForm.email} onChange={e=> setInviteForm(f=> ({ ...f, email: e.target.value }))} fullWidth />
          <Typography variant="caption" color="text.secondary">A temporary password will be auto-generated.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={()=> setInviteOpen(false)}>Cancel</Button>
            <Button variant="contained" disabled={!inviteForm.email || inviteSubmitting} onClick={handleInvite}>{inviteSubmitting? 'Sending...':'Send Invite'}</Button>
        </DialogActions>
      </Dialog>
      {/* Bulk Import Dialog */}
      <Dialog open={bulkOpen} onClose={()=> setBulkOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Bulk Import Students (CSV)</DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:2 }}>
          <Button variant="outlined" component="label">Select CSV<input type="file" accept=".csv" hidden onChange={e=> setBulkFile(e.target.files?.[0] || null)} /></Button>
          {bulkFile && <Typography variant="caption">{bulkFile.name}</Typography>}
          <Typography variant="caption" color="text.secondary">Stub: parses rows client-side only.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={()=> setBulkOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!bulkFile || bulkUploading} onClick={handleBulkUpload}>{bulkUploading? 'Processing...':'Import'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={()=> setToast(null)} anchorOrigin={{ vertical:'bottom', horizontal:'right' }}>
        {toast && <Alert severity={toast.sev} onClose={()=> setToast(null)} variant="filled">{toast.msg}</Alert>}
      </Snackbar>
    </Stack>
  );
};

// Generic user list / management. Optional roleFilter locks creation role.
const UserManagementPage: React.FC<{ token: string | undefined; roleFilter?: string; title?: string; hideRoleSelect?: boolean; }> = ({ token, roleFilter, title='User Management', hideRoleSelect }) => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [resetId, setResetId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ email:'', name:'', role:'viewer', password:'' });
  const [newPassword, setNewPassword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [pendingSearch, setPendingSearch] = useState('');
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingRoleValue, setEditingRoleValue] = useState<string>('');
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true); setError(null);
    const qp = new URLSearchParams();
    qp.set('page', String(page));
    qp.set('pageSize', String(pageSize));
    if (roleFilter) qp.set('role', roleFilter);
    if (search.trim()) qp.set('search', search.trim());
    fetch(`${API_BASE.replace(/\/$/, '')}/users?${qp.toString()}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r=> { if(!r.ok) throw new Error('List failed'); return r.json(); })
      .then(j=> { setUsers(j.users || []); setTotal(j.total || 0); })
      .catch(e=> setError(e.message))
      .finally(()=> setLoading(false));
  }, [token, roleFilter, page, pageSize, search]);

  useEffect(()=> { load(); }, [load]);

  // debounce search input
  useEffect(()=> {
    const id = setTimeout(()=> { setPage(1); setSearch(pendingSearch); }, 400);
    return ()=> clearTimeout(id);
  }, [pendingSearch]);

  const handleCreate = async () => {
    if (!token) return;
    try {
      await createUser(token, form);
      setCreateOpen(false);
      setForm({ email:'', name:'', role:'viewer', password:'' });
      load();
    } catch(e:any) { setError(e.message); }
  };
  const handleExport = () => {
    if (!token) return;
    const qp = new URLSearchParams();
    if (roleFilter) qp.set('role', roleFilter);
    if (search.trim()) qp.set('search', search.trim());
    const url = `${API_BASE.replace(/\/$/, '')}/users/export.csv?${qp.toString()}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then(async r => {
      if(!r.ok) throw new Error('Export failed');
      const blob = await r.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'users_export.csv';
      document.body.appendChild(link); link.click(); setTimeout(()=> { URL.revokeObjectURL(link.href); link.remove(); }, 500);
    }).catch(e=> setError(e.message));
  };

  const confirmRoleChange = async () => {
    if (!token || !editingRoleId) return;
    try {
      await fetch(`${API_BASE.replace(/\/$/, '')}/users/${editingRoleId}/role`, { method:'PATCH', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${token}` }, body: JSON.stringify({ role: editingRoleValue }) });
      setEditingRoleId(null); setEditingRoleValue(''); load();
    } catch(e:any) { setError(e.message); }
  };
  const handleDelete = async () => {
    if (!token || !deleteId) return;
    try { await deleteUser(token, deleteId); setDeleteId(null); load(); } catch(e:any) { setError(e.message); }
  };
  const handleReset = async () => {
    if (!token || !resetId) return;
    try { await resetUserPassword(token, resetId, newPassword); setResetId(null); setNewPassword(''); } catch(e:any) { setError(e.message); }
  };

  return (
    <Stack spacing={4}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" spacing={2}>
        <Typography variant="h4" fontWeight={700}>{title}</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={handleExport}>Export CSV</Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={()=> { setCreateOpen(true); if (roleFilter) setForm(f=> ({ ...f, role: roleFilter })); }}>Add {roleFilter? roleFilter.charAt(0).toUpperCase()+roleFilter.slice(1): 'User'}</Button>
        </Stack>
      </Stack>
      <Box sx={{ display:'flex', gap:2, flexWrap:'wrap' }}>
        <TextField size="small" label="Search" value={pendingSearch} onChange={e=> setPendingSearch(e.target.value)} />
        <TextField size="small" select label="Page Size" value={pageSize} onChange={e=> { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[10,25,50,100].map(n=> <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <Typography variant="body2" sx={{ alignSelf:'center' }}>{total} total</Typography>
      </Box>
      {loading && <Typography variant="body2">Loading users...</Typography>}
      {error && <Typography variant="body2" color="error">{error}</Typography>}
      <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
        <Typography variant="h6" fontWeight={700} mb={2}>All Users</Typography>
        <Box component="table" sx={{ width:'100%', borderCollapse:'collapse', fontSize:14, '& th, & td':{ borderBottom: t=>`1px solid ${t.palette.divider}`, textAlign:'left', p:1 } }}>
          <thead>
            <tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  {editingRoleId === u.id ? (
                    <Stack direction="row" spacing={1} alignItems="center">
                      <TextField select size="small" value={editingRoleValue} onChange={e=> setEditingRoleValue(e.target.value)} sx={{ minWidth:110 }}>
                        <MenuItem value="viewer">Viewer</MenuItem>
                        <MenuItem value="coordinator">Coordinator</MenuItem>
                        <MenuItem value="mentor">Mentor</MenuItem>
                        <MenuItem value="admin">Admin</MenuItem>
                        <MenuItem value="counselor">Coordinator (legacy)</MenuItem>
                      </TextField>
                      <Button size="small" variant="contained" onClick={confirmRoleChange} disabled={!editingRoleValue}>Save</Button>
                      <Button size="small" onClick={()=> { setEditingRoleId(null); setEditingRoleValue(''); }}>Cancel</Button>
                    </Stack>
                  ) : (
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" sx={{ textTransform:'capitalize' }}>{u.role}</Typography>
                      <Button size="small" variant="text" onClick={()=> { setEditingRoleId(u.id); setEditingRoleValue(u.role); }}>Edit</Button>
                    </Stack>
                  )}
                </td>
                <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                <td>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="outlined" onClick={()=> setResetId(u.id)}>Reset PW</Button>
                    <Button size="small" color="error" variant="outlined" onClick={()=> setDeleteId(u.id)}>Delete</Button>
                  </Stack>
                </td>
              </tr>
            ))}
          </tbody>
        </Box>
        <Stack direction="row" spacing={1} justifyContent="flex-end" mt={2}>
          <Button size="small" disabled={page<=1} onClick={()=> setPage(p=> Math.max(1,p-1))}>Prev</Button>
          <Typography variant="body2" sx={{ alignSelf:'center' }}>Page {page} / {totalPages}</Typography>
          <Button size="small" disabled={page>=totalPages} onClick={()=> setPage(p=> Math.min(totalPages,p+1))}>Next</Button>
        </Stack>
      </Paper>

      {/* Create Dialog */}
      <Dialog open={createOpen} onClose={()=> setCreateOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add {roleFilter? roleFilter.charAt(0).toUpperCase()+roleFilter.slice(1): 'User'}</DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:2 }}>
          <TextField label="Name" fullWidth value={form.name} onChange={e=> setForm(f=> ({ ...f, name: e.target.value }))} />
          <TextField label="Email" fullWidth type="email" value={form.email} onChange={e=> setForm(f=> ({ ...f, email: e.target.value }))} />
            <TextField label="Role" select fullWidth value={form.role} disabled={!!roleFilter || hideRoleSelect} onChange={e=> setForm(f=> ({ ...f, role: e.target.value }))}>
              <MenuItem value="viewer">Viewer</MenuItem>
              <MenuItem value="coordinator">Coordinator</MenuItem>
              <MenuItem value="mentor">Mentor</MenuItem>
              <MenuItem value="admin">Admin</MenuItem>
            </TextField>
          <TextField label="Password" fullWidth type="password" value={form.password} onChange={e=> setForm(f=> ({ ...f, password: e.target.value }))} helperText="Min 8 characters" />
        </DialogContent>
        <DialogActions>
          <Button onClick={()=> setCreateOpen(false)}>Cancel</Button>
          <Button onClick={()=> { if (roleFilter) { handleCreate(); } else { handleCreate(); } }} variant="contained" disabled={!form.email || form.password.length<8}>Create</Button>
        </DialogActions>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetId} onClose={()=> setResetId(null)} fullWidth maxWidth="xs">
        <DialogTitle>Reset Password</DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:2 }}>
          <TextField label="New Password" type="password" value={newPassword} onChange={e=> setNewPassword(e.target.value)} helperText="Min 8 characters" />
        </DialogContent>
        <DialogActions>
          <Button onClick={()=> setResetId(null)}>Cancel</Button>
          <Button variant="contained" disabled={newPassword.length<8} onClick={handleReset}>Save</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={!!deleteId} onClose={()=> setDeleteId(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete User</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Are you sure you want to delete this user? This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={()=> setDeleteId(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

import { getMe, updateMe, changeMyPassword } from '../auth/api';

const ProfilePage: React.FC<{ token: string; onLogout: ()=>void; }> = ({ token, onLogout }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [data, setData] = useState<{ name:string; email:string; role:string } | null>(null);
  const [form, setForm] = useState({ name:'', email:'' });
  const [pwdForm, setPwdForm] = useState({ current:'', next:'', confirm:'' });
  const dirty = data && (form.name !== data.name || form.email !== data.email);
  useEffect(()=> {
    setLoading(true); setError(null);
    getMe(token).then(r => { setData(r.user); setForm({ name:r.user.name, email:r.user.email }); }).catch(e=> setError(e.message)).finally(()=> setLoading(false));
  }, [token]);
  const saveProfile = async () => {
    if (!dirty) return;
    setSaving(true); setError(null); setSuccess(null);
    try {
      const r = await updateMe(token, { name: form.name !== data!.name ? form.name : undefined, email: form.email !== data!.email ? form.email : undefined });
      if (r.requireRelogin) { setSuccess('Profile updated. Please login again.'); setTimeout(()=> onLogout(), 1300); return; }
      setData(r.user); setSuccess('Profile saved');
    } catch(e:any) { setError(e.message); }
    finally { setSaving(false); }
  };
  const changePassword = async () => {
    if (!pwdForm.current || !pwdForm.next || pwdForm.next !== pwdForm.confirm) return;
    setPwdSaving(true); setError(null); setSuccess(null);
    try {
      const r = await changeMyPassword(token, { currentPassword: pwdForm.current, newPassword: pwdForm.next });
      if (r.requireRelogin) { setSuccess('Password changed. Re-authenticating...'); setTimeout(()=> onLogout(), 1200); }
    } catch(e:any) { setError(e.message); }
    finally { setPwdSaving(false); setPwdForm({ current:'', next:'', confirm:'' }); }
  };
  const pwdWeak = pwdForm.next && pwdForm.next.length < 8;
  return (
    <Stack spacing={3}>
      <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3, position:'relative' }}>
        <Typography variant="h5" fontWeight={700} mb={1}>My Profile</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>Update your personal information. Changing email or password will require signing in again.</Typography>
        {loading && <Typography variant="body2">Loading profile...</Typography>}
        {error && <Alert severity="error" sx={{ mb:2 }} onClose={()=> setError(null)}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb:2 }} onClose={()=> setSuccess(null)}>{success}</Alert>}
        {data && (
          <Stack spacing={2}>
            <Stack direction={{ xs:'column', sm:'row' }} spacing={2}>
              <TextField label="Name" fullWidth value={form.name} onChange={e=> setForm(f=> ({ ...f, name: e.target.value }))} />
              <TextField label="Email" type="email" fullWidth value={form.email} onChange={e=> setForm(f=> ({ ...f, email: e.target.value }))} />
            </Stack>
            <Stack direction="row" spacing={1}>
              <Button variant="contained" disabled={!dirty || saving} onClick={saveProfile}>{saving? 'Saving...':'Save Changes'}</Button>
              {dirty && <Button disabled={saving} onClick={()=> setForm({ name:data.name, email:data.email })}>Reset</Button>}
            </Stack>
            <Divider />
            <Typography variant="h6" fontWeight={600}>Change Password</Typography>
            <Stack direction={{ xs:'column', sm:'row' }} spacing={2}>
              <TextField label="Current Password" type="password" fullWidth value={pwdForm.current} onChange={e=> setPwdForm(f=> ({ ...f, current: e.target.value }))} />
              <TextField label="New Password" type="password" fullWidth value={pwdForm.next} error={pwdWeak} helperText={pwdWeak ? 'Min 8 chars' : undefined} onChange={e=> setPwdForm(f=> ({ ...f, next: e.target.value }))} />
              <TextField label="Confirm" type="password" fullWidth value={pwdForm.confirm} error={!!pwdForm.confirm && pwdForm.confirm !== pwdForm.next} helperText={(pwdForm.confirm && pwdForm.confirm !== pwdForm.next) ? 'Does not match' : undefined} onChange={e=> setPwdForm(f=> ({ ...f, confirm: e.target.value }))} />
            </Stack>
            <Button variant="outlined" disabled={Boolean(pwdSaving || !pwdForm.current || !pwdForm.next || pwdForm.next !== pwdForm.confirm || pwdWeak)} onClick={changePassword}>{pwdSaving? 'Updating...':'Update Password'}</Button>
            <Divider />
            <Stack spacing={1}>
              <Typography variant="subtitle2" fontWeight={600}>Account Role</Typography>
              <Chip label={data.role} size="small" />
            </Stack>
          </Stack>
        )}
      </Paper>
      <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
        <Typography variant="h6" fontWeight={600} mb={1}>Security Tips</Typography>
        <Typography variant="body2" color="text.secondary">Use a strong password and avoid reusing credentials across services. After changing password you must login again.</Typography>
      </Paper>
    </Stack>
  );
};

const SettingsPage: React.FC = () => {
  const { dark, toggleDark } = useDarkMode();
  return (
    <Stack spacing={4}>
      <Typography variant="h4" fontWeight={700}>Settings</Typography>
      <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
        <Typography variant="h6" fontWeight={700} mb={1}>Appearance</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>Choose how the dashboard looks.</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {/* If we are currently dark, clicking Light toggles; if already light, do nothing */}
          <Button fullWidth variant={!dark ? 'contained':'outlined'} startIcon={<ColorLensIcon />} onClick={()=> dark && toggleDark()}>Light Mode</Button>
          {/* If we are currently light, clicking Dark toggles; if already dark, do nothing */}
          <Button fullWidth variant={dark ? 'contained':'outlined'} startIcon={<ColorLensIcon />} onClick={()=> !dark && toggleDark()}>Dark Mode</Button>
        </Stack>
      </Paper>
      <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
        <Typography variant="h6" fontWeight={700} mb={1}>Account</Typography>
        <Typography variant="body2" color="text.secondary">Additional account settings to be added.</Typography>
      </Paper>
    </Stack>
  );
};

const AuditLogsPage: React.FC<{ token: string | undefined }> = ({ token }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true); setError(null);
    fetchAuditLogs(token, { page, pageSize })
      .then(r => { setLogs(r.logs); setTotal(r.total); })
      .catch(e => setError(e.message))
      .finally(()=> setLoading(false));
  }, [token, page, pageSize]);

  useEffect(()=> { load(); }, [load]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Typography variant="h4" fontWeight={700}>Audit Logs</Typography>
        <TextField select size="small" label="Page Size" value={pageSize} onChange={e=> { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[25,50,100,200].map(n=> <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
      </Stack>
      {loading && (
        <Stack spacing={0.6}>
          {Array.from({ length:10 }).map((_,i)=>(<Skeleton key={i} variant="rounded" height={28} />))}
        </Stack>
      )}
      {error && <Typography variant="body2" color="error">{error}</Typography>}
      <Paper elevation={0} sx={{ p:2, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3, overflowX:'auto' }}>
        <Box component="table" sx={{ width:'100%', borderCollapse:'collapse', fontSize:13, '& th, & td':{ borderBottom: t=>`1px solid ${t.palette.divider}`, p:0.75, textAlign:'left' } }}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>Actor</th>
              <th>User</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map(l => (
              <tr key={l.id}>
                <td>{new Date(l.createdAt).toLocaleString()}</td>
                <td><Chip size="small" label={l.action} /></td>
                <td>{l.actorId || '-'}</td>
                <td>{l.userId || '-'}</td>
                <td style={{ maxWidth: 320, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{l.details || ''}</td>
              </tr>
            ))}
            {logs.length === 0 && !loading && <tr><td colSpan={5}><Typography variant="body2" color="text.secondary">No logs.</Typography></td></tr>}
          </tbody>
        </Box>
        <Stack direction="row" spacing={1} justifyContent="flex-end" mt={2}>
          <Button size="small" disabled={page<=1} onClick={()=> setPage(p=> Math.max(1,p-1))}>Prev</Button>
          <Typography variant="body2" sx={{ alignSelf:'center' }}>Page {page} / {totalPages}</Typography>
          <Button size="small" disabled={page>=totalPages} onClick={()=> setPage(p=> Math.min(totalPages,p+1))}>Next</Button>
        </Stack>
      </Paper>
    </Stack>
  );
};

// --- Layout shell ---
const AdminApp: React.FC = () => {
  const { session, logout } = useAuth();
  // dark mode now controlled globally via context
  const [page, setPage] = useState<'dashboard' | 'users' | 'admins' | 'mentors' | 'counselors' | 'students' | 'audit' | 'profile' | 'settings' | 'overview' | 'notifications' | 'import'>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [counts, setCounts] = useState<AdminCounts>({ totalUsers: 0, admins: 0, mentors: 0, counselors: 0 });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [pendingSearch, setPendingSearch] = useState('');
  const [searchDebounceId, setSearchDebounceId] = useState<number | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);

  const fetchCounts = useCallback(async () => {
    if (!session?.token) return;
    const base = API_BASE.replace(/\/$/, '');
    const getTotal = async (role?: string) => {
      const qp = new URLSearchParams();
      qp.set('page', '1');
      qp.set('pageSize', '1');
      if (role) qp.set('role', role);
      const r = await fetch(`${base}/users?${qp.toString()}`, { headers: { Authorization: `Bearer ${session.token}` } });
      if (!r.ok) throw new Error('Counts failed');
      const j = await r.json();
      return Number(j.total || 0);
    };
    try {
      const [totalUsers, admins, mentors, counselors] = await Promise.all([
        getTotal(),
        getTotal('admin'),
        getTotal('mentor'),
        getTotal('coordinator')
      ]);
      setCounts({ totalUsers, admins, mentors, counselors });
    } catch {
      // ignore
    }
  }, [session?.token]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  // Role guard
  const decodedRole = React.useMemo(() => {
    try { if (!session?.token) return undefined; const p = JSON.parse(atob(session.token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); return p.role || p.user?.role; } catch { return undefined; }
  }, [session]);
  if (!session) return <Typography sx={{ p:4 }}>Not authenticated.</Typography>;
  if (decodedRole !== 'admin') {
    return <Box sx={{ p:4 }}><Typography variant="h5" fontWeight={700}>Unauthorized</Typography><Typography variant="body2" color="text.secondary">Admin role required.</Typography></Box>;
  }

  const fetchStudents = useCallback((overrideSearch?: string) => {
    if (!session?.token) return;
    setLoading(true); setErr(null);
    const q = (overrideSearch ?? search).trim();
    const url = `${API.students}?page=1&pageSize=50${q? `&search=${encodeURIComponent(q)}`:''}`;
    fetch(url, { headers: { Authorization: `Bearer ${session.token}` } })
      .then(r => { if (!r.ok) throw new Error(`Status ${r.status}`); return r.json(); })
      .then(json => {
        const raw = (json.data || json.students || []);
        const mapped: AdminStudent[] = raw.map((s: any, i: number) => {
          const year = typeof s.year === 'number' ? s.year : (s.year ? Number(s.year) : null);
          return {
            id: s.id || s._id || `stu-${i}`,
            name: s.name || `Student ${i + 1}`,
            email: s.email || `student${i + 1}@example.com`,
            studentCode: s.studentCode ?? s.code,
            program: s.program ?? null,
            year: Number.isFinite(year as any) ? (year as number) : null,
            mentorId: s.mentorId ?? null
          };
        });
        setStudents(mapped);
      })
      .catch(e => setErr(e.message))
      .finally(()=> setLoading(false));
  }, [session, search]);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);

  // Debounce search input changes -> update search state triggers data fetch
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setPendingSearch(value);
    if (searchDebounceId) window.clearTimeout(searchDebounceId);
    const id = window.setTimeout(() => {
      setSearch(value);
    }, 400);
    setSearchDebounceId(id);
  };

  const handleExport = useCallback(() => {
    if (!session?.token || exporting) return;
    setExporting(true);
    const url = `${API.students}/export.csv`;
    fetch(url, { headers: { Authorization: `Bearer ${session.token}` } })
      .then(async r => {
        if (!r.ok) throw new Error(`Export failed (${r.status})`);
        const blob = await r.blob();
        const filename = (() => {
          const dispo = r.headers.get('Content-Disposition');
            if (dispo) {
              const m = dispo.match(/filename="?([^";]+)"?/i); if (m) return m[1];
            }
            return 'students_export.csv';
        })();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        setTimeout(()=> { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
      })
      .catch(e => setErr(e.message))
      .finally(()=> setExporting(false));
  }, [session, exporting]);

  const pageOrder: Array<typeof page> = ['dashboard','overview','users','admins','mentors','students','counselors','audit','notifications','import','profile','settings'];
  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return <DashboardPage students={students} counts={counts} onExport={handleExport} exporting={exporting} onGo={setPage} />;
      case 'overview':
        return <OverviewPage students={students} counts={counts} auditToken={session?.token} onExport={handleExport} exporting={exporting} onOpenStudent={(id)=> setProfileId(id)} />;
      case 'users':
        return <UserManagementPage token={session?.token} />;
      case 'admins':
        return <UserManagementPage token={session?.token} roleFilter="admin" title="Manage Admins" hideRoleSelect />;
      case 'mentors':
        return <UserManagementPage token={session?.token} roleFilter="mentor" title="Manage Mentor" hideRoleSelect />;
      case 'students':
        return (
          <Paper elevation={0} sx={{ p:3, border: t=>`1px solid ${t.palette.divider}`, borderRadius:3 }}>
            <Typography variant="h5" fontWeight={700} mb={2}>Manage Students</Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>Search box (top) filters this list.</Typography>
            <Box component="table" sx={{ width:'100%', borderCollapse:'collapse', fontSize:14, '& th, & td':{ borderBottom: t=>`1px solid ${t.palette.divider}`, textAlign:'left', p:1 } }}>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Student Code</th><th>Program</th><th>Year</th><th>Assignment</th></tr>
              </thead>
              <tbody>
                {students.map(s => (
                  <tr key={s.id} style={{ cursor:'pointer' }} onClick={()=> setProfileId(s.id)}>
                    <td>{s.name}</td>
                    <td>{s.email}</td>
                    <td>{s.studentCode || '—'}</td>
                    <td>{s.program || '—'}</td>
                    <td>{s.year ?? '—'}</td>
                    <td>{s.mentorId ? <Chip size="small" color="success" label="Assigned" /> : <Chip size="small" label="Unassigned" />}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Paper>
        );
      case 'counselors':
        return <UserManagementPage token={session?.token} roleFilter="coordinator" title="Manage Coordinator" hideRoleSelect />;
      case 'audit':
        return <AuditLogsPage token={session?.token} />;
      case 'notifications':
        return <Notifications />;
      case 'import':
        return <StudentImport />;
      case 'profile':
        return session?.token ? <ProfilePage token={session.token} onLogout={logout} /> : null;
      case 'settings':
        return <SettingsPage />;
      default:
        return null;
    }
  };

  return (
    <Box sx={{ display:'flex', minHeight:'100vh', bgcolor: theme=> theme.palette.background.default }}>
      {/* Sidebar */}
      <Box sx={{ width: sidebarOpen? 250: 74, transition:'width 240ms', borderRight: theme=> `1px solid ${theme.palette.divider}`, display:'flex', flexDirection:'column' }}>
        <Box sx={{ p:1.5, display:'flex', alignItems:'center', justifyContent: sidebarOpen? 'space-between':'center' }}>
          {sidebarOpen && <Typography variant="h6" fontWeight={700}>Admin</Typography>}
          <IconButton size="small" onClick={()=> setSidebarOpen(o=>!o)}><MenuIcon fontSize="small" /></IconButton>
        </Box>
        <Divider />
        <Stack spacing={0.5} sx={{ p:1.5, flex:1 }}>
          <NavBtn active={page==='dashboard'} icon={<SpaceDashboardIcon fontSize="small" />} label="Admin Dashboard" onClick={()=> setPage('dashboard')} open={sidebarOpen} />
          <NavBtn active={page==='users'} icon={<GroupIcon fontSize="small" />} label="All Users" onClick={()=> setPage('users')} open={sidebarOpen} />
          <NavBtn active={page==='admins'} icon={<GroupIcon fontSize="small" />} label="Admins" onClick={()=> setPage('admins')} open={sidebarOpen} />
          <NavBtn active={page==='mentors'} icon={<GroupIcon fontSize="small" />} label="Manage Mentor" onClick={()=> setPage('mentors')} open={sidebarOpen} />
          <NavBtn active={page==='students'} icon={<GroupIcon fontSize="small" />} label="Manage Students" onClick={()=> setPage('students')} open={sidebarOpen} />
          <NavBtn active={page==='counselors'} icon={<GroupIcon fontSize="small" />} label="Manage Coordinator" onClick={()=> setPage('counselors')} open={sidebarOpen} />
          <NavBtn active={page==='audit'} icon={<SpaceDashboardIcon fontSize="small" />} label="Audit Logs" onClick={()=> setPage('audit')} open={sidebarOpen} />
          <Divider flexItem sx={{ my:1 }} />
          <NavBtn active={page==='overview'} icon={<SpaceDashboardIcon fontSize="small" />} label="Overview" onClick={()=> setPage('overview')} open={sidebarOpen} />
          <NavBtn active={page==='notifications'} icon={<SpaceDashboardIcon fontSize="small" />} label="Notifications" onClick={()=> setPage('notifications')} open={sidebarOpen} />
          <NavBtn active={page==='import'} icon={<SettingsIcon fontSize="small" />} label="Import" onClick={()=> setPage('import')} open={sidebarOpen} />
          <Divider flexItem sx={{ my:1 }} />
          <NavBtn active={page==='profile'} icon={<PersonIcon fontSize="small" />} label="Profile" onClick={()=> setPage('profile')} open={sidebarOpen} />
          <NavBtn active={page==='settings'} icon={<SettingsIcon fontSize="small" />} label="Settings" onClick={()=> setPage('settings')} open={sidebarOpen} />
        </Stack>
        <Divider />
        <Stack spacing={1.5} sx={{ p:1.5 }}>
          <Button size="small" variant="outlined" startIcon={<LogoutIcon fontSize="small" />} onClick={()=> logout()} sx={{ justifyContent: sidebarOpen? 'flex-start':'center' }}>{sidebarOpen? 'Logout':'Out'}</Button>
        </Stack>
      </Box>
      {/* Main */}
      <Box sx={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <Box component="header" sx={{ position:'sticky', top:0, zIndex:5, backdropFilter:'blur(12px)', bgcolor: theme=> theme.palette.background.paper + 'CC', borderBottom: theme=> `1px solid ${theme.palette.divider}`, px:3, py:1.5, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ flex:1, minWidth:0 }}>
            <Box sx={{ position:'relative', width: sidebarOpen? 260: 200, maxWidth: '60%' }}>
              <SearchIcon fontSize="small" style={{ position:'absolute', top:8, left:8, opacity:0.6 }} />
              <input
                placeholder="Search students..."
                value={pendingSearch}
                onChange={handleSearchChange}
                style={{ width:'100%', padding:'8px 10px 8px 30px', borderRadius:8, outline:'none', border:'1px solid rgba(0,0,0,0.2)', background:'transparent', color:'inherit' }}
              />
            </Box>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={2}>
            <ApiStatus />
            <IconButton size="small"><ChatBubbleOutlineIcon fontSize="small" /></IconButton>
            <Stack direction="row" spacing={1} alignItems="center">
              <Avatar sx={{ width:40, height:40, bgcolor:'primary.main' }}>{decodedRole?.charAt(0).toUpperCase() || 'A'}</Avatar>
              <Box sx={{ display: { xs:'none', sm:'block' } }}>
                <Typography variant="subtitle2" fontWeight={600} noWrap>{decodedRole || 'Admin'}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap>{(session as any)?.email || 'admin@example.com'}</Typography>
              </Box>
            </Stack>
          </Stack>
        </Box>
  <Box component="main" sx={{ flex:1, px:{ xs:2, md:3 }, py:{ xs:2, md:3 }, overflowY:'auto', display:'flex', flexDirection:'column', gap:3 }}>
          {loading && <Typography variant="body2">Loading students...</Typography>}
          {err && <Typography color="error" variant="body2" sx={{ mb:1 }}>{err}</Typography>}
          {/** Determine direction (forward/backward) based on index in pageOrder for slide animation */}
          {(() => {
            const currentIdx = pageOrder.indexOf(page);
            const prevIdx = pageOrder.indexOf((renderPage as any)._prevPage || page);
            const direction = currentIdx >= prevIdx ? 'forward' : 'backward';
            (renderPage as any)._prevPage = page;
            // Choose variant: dashboard/overview -> scale, settings/profile -> stack, others -> slide
            let variant: 'fade' | 'slide' | 'scale' | 'stack' = 'slide';
            if (page === 'dashboard') variant = 'scale';
            else if (page === 'overview') variant = 'stack';
            else if (['settings','profile'].includes(page)) variant = 'stack';
            return (
              <PageTransition pageKey={page} variant={variant} direction={direction as any}>
                {renderPage()}
              </PageTransition>
            );
          })()}
        </Box>
        {/** Student Profile Drawer */}
        <StudentProfileDrawer
          open={!!profileId}
          student={profileId ? students.find(s=> s.id===profileId) || null : null}
          onClose={()=> setProfileId(null)}
        />
      </Box>
    </Box>
  );
};

const NavBtn: React.FC<{ active: boolean; icon: React.ReactNode; label: string; onClick: ()=>void; open: boolean; }> = ({ active, icon, label, onClick, open }) => (
  <Button onClick={onClick} startIcon={open? icon: undefined} size="small" variant={active? 'contained':'text'} fullWidth sx={{ justifyContent: open? 'flex-start':'center', fontWeight:600, borderRadius:2, minHeight:38 }}>{open? label: (active? icon: icon)}</Button>
);

export default AdminApp;

