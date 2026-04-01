import React from 'react';
import {
  Typography,
  Box,
  Paper,
  Stack,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  FormControl,
  Select,
  MenuItem,
  Divider,
  IconButton,
  Avatar,
  Checkbox,
  Snackbar,
  Alert,
} from '@mui/material';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard';
import GroupIcon from '@mui/icons-material/Group';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import PersonIcon from '@mui/icons-material/Person';
import SettingsIcon from '@mui/icons-material/Settings';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import { API, API_BASE } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useDarkMode } from '../theme/DarkModeContext';

type MentorUser = { id: string; name: string; email: string; role: string };
type StudentRow = { id: string; name: string; email: string; studentCode?: string; program?: string | null; year?: number | null; mentorId?: string | null };

function decodeRole(token: string | undefined) {
  if (!token) return undefined;
  try {
    const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p?.role || p?.user?.role;
  } catch {
    return undefined;
  }
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = { 'Content-Type': 'application/json', ...(init?.headers || {}) };
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error || body?.message || JSON.stringify(body);
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${res.status}${detail ? ': ' + detail : ''}`);
  }
  return res.json();
}

const ProfilePage: React.FC = () => (
  <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
    <Typography variant="h5" fontWeight={700} mb={1}>
      My Profile
    </Typography>
    <Typography variant="body2" color="text.secondary">
      Profile settings and user information will be displayed here.
    </Typography>
  </Paper>
);

const SettingsPage: React.FC = () => {
  const { dark, toggleDark } = useDarkMode();
  return (
    <Stack spacing={4}>
      <Typography variant="h4" fontWeight={700}>
        Settings
      </Typography>
      <Paper elevation={0} sx={{ p: 3, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
        <Typography variant="h6" fontWeight={700} mb={1}>
          Appearance
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          Choose how the dashboard looks.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Button fullWidth variant={!dark ? 'contained' : 'outlined'} onClick={() => dark && toggleDark()}>
            Light Mode
          </Button>
          <Button fullWidth variant={dark ? 'contained' : 'outlined'} onClick={() => !dark && toggleDark()}>
            Dark Mode
          </Button>
        </Stack>
      </Paper>
    </Stack>
  );
};

const AssignmentsPage: React.FC<{
  students: StudentRow[];
  mentors: MentorUser[];
  mentorById: Map<string, MentorUser>;
  loading: boolean;
  error: string | null;
  savingId: string | null;
  onRefresh: () => void;
  onAssign: (studentId: string, mentorId: string) => void;
}> = ({ students, mentors, mentorById, loading, error, savingId, onRefresh, onAssign }) => (
  <Stack spacing={2.5}>
    <Paper elevation={0} sx={{ p: 2, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h5" fontWeight={800}>
          Mentor Assignments
        </Typography>
        <Button onClick={onRefresh} disabled={loading} size="small" variant="outlined">
          Refresh
        </Button>
      </Stack>
      {error && (
        <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
          {error}
        </Typography>
      )}
      {loading ? (
        <Box sx={{ py: 3, display: 'flex', justifyContent: 'center' }}>
          <CircularProgress size={22} />
        </Box>
      ) : (
        <TableContainer sx={{ mt: 1.5 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Student</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Current Mentor</TableCell>
                <TableCell>Assign / Reassign</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {students.map((s) => {
                const current = s.mentorId ? mentorById.get(s.mentorId) : null;
                return (
                  <TableRow key={s.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700} noWrap>
                        {s.name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {s.email}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {current ? current.name || current.email : 'Unassigned'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <FormControl size="small" sx={{ minWidth: 220 }} disabled={savingId === s.id}>
                        <Select
                          value={s.mentorId || ''}
                          displayEmpty
                          onChange={(e) => {
                            const v = String(e.target.value || '');
                            if (!v) return;
                            onAssign(s.id, v);
                          }}
                          renderValue={(val) => {
                            if (!val)
                              return (
                                <Typography variant="caption" color="text.secondary">
                                  Select mentor…
                                </Typography>
                              );
                            const m = mentorById.get(String(val));
                            return <Typography variant="caption">{m ? m.name || m.email : String(val)}</Typography>;
                          }}
                        >
                          <MenuItem value="" disabled>
                            <em>Select mentor…</em>
                          </MenuItem>
                          {mentors.map((m) => (
                            <MenuItem key={m.id} value={m.id}>
                              {m.name || m.email} ({m.role})
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>

    <Paper elevation={0} sx={{ p: 2, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
      <Typography variant="subtitle1" fontWeight={800}>
        Mentors / Teachers
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {mentors.length} total
      </Typography>
    </Paper>
  </Stack>
);

const ManageStudentsPage: React.FC<{
  students: StudentRow[];
  mentors: MentorUser[];
  mentorById: Map<string, MentorUser>;
  loading: boolean;
  error: string | null;
  savingId: string | null;
  onRefresh: () => void;
  onAssign: (studentId: string, mentorId: string) => void;
}> = ({ students, mentors, mentorById, loading, error, savingId, onRefresh, onAssign }) => (
  <Paper elevation={0} sx={{ p: 2, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Typography variant="h5" fontWeight={800}>
        Manage Students
      </Typography>
      <Button onClick={onRefresh} disabled={loading} size="small" variant="outlined">
        Refresh
      </Button>
    </Stack>
    {error && (
      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
        {error}
      </Typography>
    )}
    {loading ? (
      <Box sx={{ py: 3, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={22} />
      </Box>
    ) : (
      <TableContainer sx={{ mt: 1.5 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Student</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Program</TableCell>
              <TableCell>Year</TableCell>
              <TableCell>Current Mentor</TableCell>
              <TableCell>Assign / Reassign</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {students.map((s) => {
              const current = s.mentorId ? mentorById.get(s.mentorId) : null;
              return (
                <TableRow key={s.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700} noWrap>
                      {s.name}
                    </Typography>
                    {s.studentCode && (
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {s.studentCode}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {s.email}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {s.program || '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {s.year ?? '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {current ? current.name || current.email : 'Unassigned'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <FormControl size="small" sx={{ minWidth: 220 }} disabled={savingId === s.id}>
                      <Select
                        value={s.mentorId || ''}
                        displayEmpty
                        onChange={(e) => {
                          const v = String(e.target.value || '');
                          if (!v) return;
                          onAssign(s.id, v);
                        }}
                        renderValue={(val) => {
                          if (!val)
                            return (
                              <Typography variant="caption" color="text.secondary">
                                Select mentor…
                              </Typography>
                            );
                          const m = mentorById.get(String(val));
                          return <Typography variant="caption">{m ? m.name || m.email : String(val)}</Typography>;
                        }}
                      >
                        <MenuItem value="" disabled>
                          <em>Select mentor…</em>
                        </MenuItem>
                        {mentors.map((m) => (
                          <MenuItem key={m.id} value={m.id}>
                            {m.name || m.email} ({m.role})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    )}
  </Paper>
);

const ManageMentorsPage: React.FC<{
  students: StudentRow[];
  mentors: MentorUser[];
  mentorById: Map<string, MentorUser>;
  loading: boolean;
  error: string | null;
  saving: boolean;
  selectedMentorId: string;
  selectedStudentIds: Set<string>;
  onSetSelectedMentorId: (id: string) => void;
  onToggleStudent: (studentId: string) => void;
  onToggleAllVisible: (checked: boolean) => void;
  onBulkAssign: () => void;
  onRefresh: () => void;
}> = ({
  students,
  mentors,
  mentorById,
  loading,
  error,
  saving,
  selectedMentorId,
  selectedStudentIds,
  onSetSelectedMentorId,
  onToggleStudent,
  onToggleAllVisible,
  onBulkAssign,
  onRefresh,
}) => {
  const selectedMentor = selectedMentorId ? mentors.find((m) => m.id === selectedMentorId) : null;
  const allVisibleChecked = students.length > 0 && students.every((s) => selectedStudentIds.has(s.id));
  const someVisibleChecked = students.some((s) => selectedStudentIds.has(s.id));

  return (
    <Stack spacing={2.5}>
      <Paper elevation={0} sx={{ p: 2, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={800}>
              Manage Mentors
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Select a mentor/teacher, then bulk-assign selected students.
            </Typography>
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }}>
            <Button onClick={onRefresh} disabled={loading || saving} size="small" variant="outlined">
              Refresh
            </Button>
            <Button
              onClick={onBulkAssign}
              disabled={saving || !selectedMentorId || selectedStudentIds.size === 0}
              size="small"
              variant="contained"
            >
              {saving ? 'Assigning…' : `Assign ${selectedStudentIds.size} student(s)`}
            </Button>
          </Stack>
        </Stack>

        {error && (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            {error}
          </Typography>
        )}

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mt: 2 }}>
          <FormControl size="small" sx={{ minWidth: 260 }} disabled={saving}>
            <Select
              value={selectedMentorId}
              displayEmpty
              onChange={(e) => onSetSelectedMentorId(String(e.target.value || ''))}
              renderValue={(val) => {
                if (!val)
                  return (
                    <Typography variant="caption" color="text.secondary">
                      Select mentor/teacher…
                    </Typography>
                  );
                const m = mentorById.get(String(val));
                return <Typography variant="caption">{m ? m.name || m.email : String(val)}</Typography>;
              }}
            >
              <MenuItem value="" disabled>
                <em>Select mentor/teacher…</em>
              </MenuItem>
              {mentors.map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.name || m.email} ({m.role})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              Selected mentor: {selectedMentor ? selectedMentor.name || selectedMentor.email : '—'}
            </Typography>
          </Box>
        </Stack>
      </Paper>

      <Paper elevation={0} sx={{ p: 2, border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
        {loading ? (
          <Box sx={{ py: 3, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress size={22} />
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={allVisibleChecked}
                      indeterminate={!allVisibleChecked && someVisibleChecked}
                      onChange={(e) => onToggleAllVisible(e.target.checked)}
                      disabled={saving || students.length === 0}
                    />
                  </TableCell>
                  <TableCell>Student</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Current Mentor</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {students.map((s) => {
                  const current = s.mentorId ? mentorById.get(s.mentorId) : null;
                  const checked = selectedStudentIds.has(s.id);
                  return (
                    <TableRow key={s.id} hover onClick={() => !saving && onToggleStudent(s.id)} sx={{ cursor: saving ? 'default' : 'pointer' }}>
                      <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={checked} onChange={() => onToggleStudent(s.id)} disabled={saving} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {s.name}
                        </Typography>
                        {s.studentCode && (
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {s.studentCode}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {s.email}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {current ? current.name || current.email : 'Unassigned'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Stack>
  );
};

const CounselorApp: React.FC = () => {
  const { session, logout } = useAuth();
  const token = session?.token;
  const role = decodeRole(token) || session?.role;

  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [page, setPage] = React.useState<'dashboard' | 'manage-students' | 'manage-mentors' | 'profile' | 'settings'>('dashboard');
  const [query, setQuery] = React.useState('');
  const [lastSync, setLastSync] = React.useState<string>('—');
  const [toast, setToast] = React.useState<{ msg: string; sev: 'success' | 'error' } | null>(null);

  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [mentors, setMentors] = React.useState<MentorUser[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = React.useState(false);
  const [selectedMentorId, setSelectedMentorId] = React.useState('');
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<Set<string>>(new Set());

  const mentorById = React.useMemo(() => {
    const map = new Map<string, MentorUser>();
    mentors.forEach((m) => map.set(m.id, m));
    return map;
  }, [mentors]);

  const load = React.useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${token}` };

      const studentsResp = await fetch(`${API.students}?page=1&pageSize=200`, { headers });
      if (!studentsResp.ok) throw new Error(`Students list failed (${studentsResp.status})`);
      const studentsJson = await studentsResp.json();
      const list = studentsJson?.data || [];
      setStudents(
        list.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          studentCode: s.studentCode,
          program: s.program ?? null,
          year: s.year ?? null,
          mentorId: s.mentorId ?? null,
        }))
      );

      const [mentorJson, teacherJson] = await Promise.all([
        json<{ ok: boolean; users: MentorUser[] }>(`${API_BASE.replace(/\/$/, '')}/users?role=mentor`, { headers }),
        json<{ ok: boolean; users: MentorUser[] }>(`${API_BASE.replace(/\/$/, '')}/users?role=teacher`, { headers }),
      ]);

      const merged = [...(mentorJson.users || []), ...(teacherJson.users || [])];
      const seen = new Set<string>();
      setMentors(merged.filter((u) => (seen.has(u.id) ? false : (seen.add(u.id), true))));

      try {
        setLastSync(new Date().toLocaleString());
      } catch {
        setLastSync('—');
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    load();
  }, [load]);

  const assign = async (studentId: string, mentorId: string) => {
    if (!token) return;
    setSavingId(studentId);
    try {
      const resp = await json<any>(`${API_BASE.replace(/\/$/, '')}/assignments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ studentId, mentorId }),
      });
      if (!resp?.ok) throw new Error('Assign failed');
      setStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, mentorId } : s)));
      try {
        window.dispatchEvent(new CustomEvent('pk:students-updated'));
      } catch {
        /* ignore */
      }
    } catch (e: any) {
      setToast({ msg: e?.message || 'Assign failed', sev: 'error' });
    } finally {
      setSavingId(null);
    }
  };

  const bulkAssign = async () => {
    if (!token) return;
    if (!selectedMentorId || selectedStudentIds.size === 0) return;
    setBulkSaving(true);
    try {
      for (const studentId of Array.from(selectedStudentIds)) {
        const resp = await json<any>(`${API_BASE.replace(/\/$/, '')}/assignments`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ studentId, mentorId: selectedMentorId }),
        });
        if (!resp?.ok) throw new Error('Assign failed');
      }
      setStudents((prev) => prev.map((s) => (selectedStudentIds.has(s.id) ? { ...s, mentorId: selectedMentorId } : s)));
      setSelectedStudentIds(new Set());
      setToast({ msg: 'Bulk assignment complete', sev: 'success' });
      try {
        window.dispatchEvent(new CustomEvent('pk:students-updated'));
      } catch {
        /* ignore */
      }
    } catch (e: any) {
      setToast({ msg: e?.message || 'Bulk assign failed', sev: 'error' });
    } finally {
      setBulkSaving(false);
    }
  };

  if (!token) return null;
    if (role !== 'coordinator' && role !== 'counselor') {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h6" fontWeight={700}>
            Coordinator access required.
        </Typography>
        <Button onClick={logout} sx={{ mt: 2 }} variant="outlined">
          Logout
        </Button>
      </Box>
    );
  }

  const visibleStudents = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => (s.name || '').toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q) || (s.studentCode || '').toLowerCase().includes(q));
  }, [students, query]);

  const toggleStudentSelected = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  const toggleAllVisible = (checked: boolean) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        visibleStudents.forEach((s) => next.add(s.id));
      } else {
        visibleStudents.forEach((s) => next.delete(s.id));
      }
      return next;
    });
  };

  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return (
          <AssignmentsPage
            students={visibleStudents}
            mentors={mentors}
            mentorById={mentorById}
            loading={loading}
            error={error}
            savingId={savingId}
            onRefresh={load}
            onAssign={assign}
          />
        );
      case 'manage-students':
        return (
          <ManageStudentsPage
            students={visibleStudents}
            mentors={mentors}
            mentorById={mentorById}
            loading={loading}
            error={error}
            savingId={savingId}
            onRefresh={load}
            onAssign={assign}
          />
        );
      case 'manage-mentors':
        return (
          <ManageMentorsPage
            students={visibleStudents}
            mentors={mentors}
            mentorById={mentorById}
            loading={loading}
            error={error}
            saving={bulkSaving}
            selectedMentorId={selectedMentorId}
            selectedStudentIds={selectedStudentIds}
            onSetSelectedMentorId={setSelectedMentorId}
            onToggleStudent={toggleStudentSelected}
            onToggleAllVisible={toggleAllVisible}
            onBulkAssign={bulkAssign}
            onRefresh={load}
          />
        );
      case 'profile':
        return <ProfilePage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return null;
    }
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <Box
        sx={{
          width: sidebarOpen ? 240 : 74,
          transition: 'width 240ms',
          borderRight: (t) => `1px solid ${t.palette.divider}`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', justifyContent: sidebarOpen ? 'space-between' : 'center' }}>
          {sidebarOpen && (
            <Typography variant="h6" fontWeight={800}>
              Coordinator
            </Typography>
          )}
          <IconButton size="small" onClick={() => setSidebarOpen((o) => !o)}>
            <MenuIcon fontSize="small" />
          </IconButton>
        </Box>
        <Divider />
        <Stack spacing={0.5} sx={{ p: 1.5, flex: 1 }}>
          <NavBtn
            active={page === 'dashboard'}
            icon={<SpaceDashboardIcon fontSize="small" />}
            label="Coordinator Dashboard"
            onClick={() => setPage('dashboard')}
            open={sidebarOpen}
          />
          <NavBtn
            active={page === 'manage-students'}
            icon={<GroupIcon fontSize="small" />}
            label="Manage Students"
            onClick={() => setPage('manage-students')}
            open={sidebarOpen}
          />
          <NavBtn
            active={page === 'manage-mentors'}
            icon={<ManageAccountsIcon fontSize="small" />}
            label="Manage Mentors"
            onClick={() => setPage('manage-mentors')}
            open={sidebarOpen}
          />
          <Divider flexItem sx={{ my: 1 }} />
          <NavBtn active={page === 'profile'} icon={<PersonIcon fontSize="small" />} label="Profile" onClick={() => setPage('profile')} open={sidebarOpen} />
          <NavBtn active={page === 'settings'} icon={<SettingsIcon fontSize="small" />} label="Settings" onClick={() => setPage('settings')} open={sidebarOpen} />
        </Stack>
        <Divider />
        <Stack spacing={1.2} sx={{ p: 1.5 }}>
          <Button
            onClick={() => logout()}
            startIcon={<LogoutIcon fontSize="small" />}
            size="small"
            variant="outlined"
            sx={{ justifyContent: sidebarOpen ? 'flex-start' : 'center', borderRadius: 2 }}
          >
            {sidebarOpen ? 'Logout' : 'Out'}
          </Button>
        </Stack>
      </Box>

      {/* Main */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Box
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 5,
            backdropFilter: 'blur(12px)',
            bgcolor: (t) => t.palette.background.paper + 'CC',
            borderBottom: (t) => `1px solid ${t.palette.divider}`,
            px: 3,
            py: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box sx={{ flex: 1, maxWidth: sidebarOpen ? 420 : 340, position: 'relative', display: 'flex', gap: 1 }}>
            <SearchIcon fontSize="small" style={{ position: 'absolute', top: 8, left: 8, opacity: 0.55 }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search students..."
              style={{
                width: '60%',
                padding: '8px 10px 8px 30px',
                borderRadius: 8,
                outline: 'none',
                border: '1px solid rgba(0,0,0,0.2)',
                background: 'transparent',
                color: 'inherit',
              }}
            />
            <Button size="small" variant="outlined" onClick={() => load()} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh'}
            </Button>
          </Box>
          <Stack direction="row" spacing={2} alignItems="center">
            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              Last update: {lastSync}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center">
              <Avatar sx={{ width: 40, height: 40, bgcolor: 'primary.main' }}>C</Avatar>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <Typography variant="subtitle2" fontWeight={600} noWrap>
                  Coordinator
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  Assign mentors & teachers
                </Typography>
              </Box>
            </Stack>
          </Stack>
        </Box>

        <Box sx={{ flex: 1, p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 3, overflowY: 'auto' }}>{renderPage()}</Box>
      </Box>

      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert onClose={() => setToast(null)} severity={toast?.sev ?? 'success'} variant="filled" sx={{ width: '100%' }}>
          {toast?.msg ?? ''}
        </Alert>
      </Snackbar>
    </Box>
  );
};

const NavBtn: React.FC<{ active: boolean; icon: React.ReactNode; label: string; onClick: () => void; open: boolean }> = ({
  active,
  icon,
  label,
  onClick,
  open,
}) => (
  <Button
    onClick={onClick}
    startIcon={open ? icon : undefined}
    size="small"
    variant={active ? 'contained' : 'text'}
    fullWidth
    sx={{ justifyContent: open ? 'flex-start' : 'center', fontWeight: 600, borderRadius: 2, minHeight: 38 }}
  >
    {open ? label : icon}
  </Button>
);

export default CounselorApp;
