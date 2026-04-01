import React from 'react';
import { Drawer, Box, IconButton, Typography, Stack, Divider, Chip, LinearProgress, Tooltip, Button } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

export interface StudentProfileData {
  id: string;
  name: string;
  email: string;
  studentCode?: string;
  program?: string | null;
  year?: number | null;
  mentorId?: string | null;
}

interface Props {
  open: boolean;
  student: StudentProfileData | null;
  onClose: () => void;
}

const StudentProfileDrawer: React.FC<Props> = ({ open, student, onClose }) => {
  return (
    <Drawer anchor="right" open={open} onClose={onClose} PaperProps={{ sx:{ width:{ xs: '100%', sm: 420 }, borderLeft: t=>`1px solid ${t.palette.divider}` } }}>
      <Box sx={{ display:'flex', flexDirection:'column', height:'100%' }}>
        <Box sx={{ px:2, py:1.5, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <Typography variant="h6" fontWeight={700} noWrap>{student?.name || 'Student'}</Typography>
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Box>
        <Divider />
        {!student && <LinearProgress />}
        {student && (
          <Box sx={{ p:2, display:'flex', flexDirection:'column', gap:2, overflowY:'auto' }}>
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary">{student.email}</Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                {student.studentCode && <Chip size="small" label={student.studentCode} />}
                {student.program && <Chip size="small" variant="outlined" label={student.program} />}
                {(student.year != null) && <Chip size="small" variant="outlined" label={`Year ${student.year}`} />}
                <Chip size="small" color={student.mentorId ? 'success' : 'warning'} label={student.mentorId ? 'Assigned' : 'Unassigned'} />
              </Stack>
            </Stack>
            <Divider />
            <Box>
              <Typography variant="subtitle2" fontWeight={700} mb={0.5}>Interventions (Coming Soon)</Typography>
              <Typography variant="caption" color="text.secondary">Logs of counseling sessions and interventions will appear here.</Typography>
            </Box>
            <Divider />
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Button size="small" variant="contained" onClick={()=> window.alert('Placeholder: Flag for review')}>Flag</Button>
              <Button size="small" variant="outlined" onClick={()=> window.alert('Placeholder: Message Coordinator')}>Message Coordinator</Button>
              <Button size="small" variant="outlined" onClick={()=> window.alert('Placeholder: Generate Report')}>Report</Button>
            </Stack>
            <Box sx={{ mt:2 }}>
              <Typography variant="caption" color="text.secondary">ID: {student.id}</Typography>
            </Box>
          </Box>
        )}
      </Box>
    </Drawer>
  );
};

export default StudentProfileDrawer;