import { MODES, Tabs } from './ui';

/** Chooses between paid tasks, swaps and teams. Pass `withAll` to add "Everything". */
export default function ModeToggle({ mode, onChange, withAll = false }) {
  const items = Object.entries(MODES).map(([key, { label, icon }]) => ({ key, label, icon }));
  return <Tabs label="Type of post" items={withAll ? [{ key: '', label: 'Everything' }, ...items] : items} value={mode} onChange={onChange} />;
}
