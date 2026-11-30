import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { shortDay } from '../../lib/format';
import { isDone, sortTasks } from '../../lib/taskConfig';
import Button from '../ui/Button';
import { Field, Select } from '../ui/Field';
import Modal from '../ui/Modal';

export default function TaskHandoverDialog({ tasks, user, onClose, onDone }) {
  const [members, setMembers] = useState([]);
  const [recipient, setRecipient] = useState('');
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const pending = sortTasks(tasks.filter((task) => !isDone(task.status)));

  useEffect(() => {
    const controller = new AbortController();
    api.get('/users', { params: { active: true }, signal: controller.signal })
      .then(({ data }) => setMembers(data.users.filter((member) =>
        member._id !== user._id && (user.role === 'superadmin' || member.role !== 'superadmin'))))
      .catch((error) => { if (!controller.signal.aborted) toast.error(errorMessage(error)); });
    return () => controller.abort();
  }, [user._id, user.role]);

  const submit = async (event) => {
    event.preventDefault();
    if (saving || !recipient || !selected.length) return;
    setSaving(true);
    try {
      const { data } = await api.post('/tasks/handover', { taskIds: selected, assignedTo: recipient });
      toast.success(data.message);
      onDone();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open scroll title="Hand over tasks" description="Choose the open tasks and the colleague who will take them over."
      onClose={() => { if (!saving) onClose(); }} footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="task-handover" loading={saving} disabled={!recipient || !selected.length || selected.length > 500}>
            Assign {selected.length || ''} {selected.length === 1 ? 'task' : 'tasks'}
          </Button>
        </>
      }>
      <form id="task-handover" onSubmit={submit} className="space-y-4">
        <Field label="Assign to" required>
          <Select required value={recipient} onChange={(event) => setRecipient(event.target.value)}>
            <option value="">Select a colleague</option>
            {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
          </Select>
        </Field>
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {pending.map((task) => (
            <li key={task._id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-zinc-900" checked={selected.includes(task._id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((ids) => checked ? [...ids, task._id] : ids.filter((id) => id !== task._id));
                  }} />
                <span className="flex-1">{task.title}</span>
                <span className="shrink-0 text-xs text-zinc-500">{shortDay(task.dueDate)}</span>
              </label>
            </li>
          ))}
        </ul>
        {selected.length > 500 && <p className="text-sm text-rose-600">Select up to 500 tasks per handover.</p>}
      </form>
    </Modal>
  );
}
