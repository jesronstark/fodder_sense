import { useEffect, useState } from 'react';
import { Button, Modal, Toggle } from '../ui';
import { DAY_SHORT } from '../../utils/formatters';

export default function ScheduleModal({ open, onClose, onSave, initialData = null, saving = false }) {
  const [name, setName] = useState('');
  const [time, setTime] = useState('07:00');
  const [durationSeconds, setDurationSeconds] = useState(45);
  const [daysOfWeek, setDaysOfWeek] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [adaptiveEnabled, setAdaptiveEnabled] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      setName(initialData?.name || '');
      setTime(initialData?.time || '07:00');
      setDurationSeconds(initialData?.durationSeconds || 45);
      setDaysOfWeek(initialData?.daysOfWeek || [0, 1, 2, 3, 4, 5, 6]);
      setAdaptiveEnabled(initialData?.adaptiveEnabled !== false);
      setEnabled(initialData?.enabled !== false);
      setNotes(initialData?.notes || '');
    }
  }, [open, initialData]);

  const toggleDay = (d) => {
    setDaysOfWeek((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a schedule name.');
      return;
    }
    if (daysOfWeek.length === 0) {
      setError('Select at least one day of the week.');
      return;
    }
    setError('');
    onSave({
      name: name.trim(),
      time,
      durationSeconds: Number(durationSeconds),
      daysOfWeek,
      adaptiveEnabled,
      enabled,
      notes: notes.trim(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialData ? 'Edit Watering Schedule' : 'New Watering Schedule'}
      subtitle="The pump runs automatically at this time when Auto mode is active."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div>
          <label className="label-text" htmlFor="sch-name">Schedule Name</label>
          <input
            id="sch-name"
            className="input-field"
            placeholder="e.g., Morning Mist Cycle"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label-text" htmlFor="sch-time">Time (24h)</label>
            <input
              id="sch-time"
              type="time"
              className="input-field tabular-nums"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label-text" htmlFor="sch-dur">Duration (seconds)</label>
            <input
              id="sch-dur"
              type="number"
              min={5}
              max={600}
              className="input-field tabular-nums"
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <span className="label-text">Active Days</span>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_SHORT.map((letter, idx) => {
              const active = daysOfWeek.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  aria-pressed={active}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    active
                      ? 'bg-brand-700 text-white border-brand-700'
                      : 'bg-stone-50 dark:bg-[#0d1611] text-stone-600 dark:text-stone-400 border-stone-200 dark:border-emerald-900'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-earth-50 dark:bg-emerald-950/40">
          <div>
            <p className="text-sm font-semibold">Adaptive Weather Logic</p>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Skip when humidity is high, boost when hot.
            </p>
          </div>
          <Toggle checked={adaptiveEnabled} onChange={setAdaptiveEnabled} label="Adaptive logic" />
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-earth-50 dark:bg-emerald-950/40">
          <div>
            <p className="text-sm font-semibold">Schedule Enabled</p>
            <p className="text-xs text-stone-500 dark:text-stone-400">Turn off temporarily without deleting.</p>
          </div>
          <Toggle checked={enabled} onChange={setEnabled} label="Schedule enabled" />
        </div>

        <div>
          <label className="label-text" htmlFor="sch-notes">Notes (optional)</label>
          <input
            id="sch-notes"
            className="input-field"
            placeholder="Optional reminder..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>
            {initialData ? 'Save Changes' : 'Create Schedule'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
