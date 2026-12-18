import type { ReactNode } from 'react';
import { Button } from '../design-system/components/Button';
import './milestone-form-actions.css';

/** Shared action row for inline checklist editors and the email review popover. */
export function MilestoneFormActions({ onCancel, saving, more, submit, submitDisabled }: {
  onCancel: () => void;
  saving: boolean;
  more?: ReactNode;
  submit?: string;
  submitDisabled?: boolean;
}) {
  return <div className="milestone-form-actions">
    {more}
    <Button type="button" disabled={saving} onClick={onCancel}>Cancel</Button>
    {submit && <Button type="submit" variant="primary" disabled={saving || submitDisabled}>
      {saving ? 'Saving…' : submit}
    </Button>}
  </div>;
}
