import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';
import { Field, Modal } from './ui';

/**
 * Asks staff for the message a student gets with a warning, a block or an unblock.
 * @author = kruthinraj
 * @date = 2026-09-03
 */

const COPY = {
  warn: ['Warn', 'Send warning', 'btn-sun', 'They will see this in their notifications.'],
  block: ['Block', 'Block student', 'btn-danger', 'They cannot use SkillBridge until you unblock them.'],
  unblock: ['Unblock', 'Unblock student', 'btn-primary', 'They can use SkillBridge again straight away.'],
};

export default function AdminActionModal({ user, actionType, busy, onConfirm, onClose }) {
  const [verb, button, look, text] = COPY[actionType];
  const [message, setMessage] = useState('');
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const input = useRef(null);

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setImage(await compressImage(file));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not use that picture');
    }
  };
  const submit = (event) => {
    event.preventDefault();
    onConfirm(user.id, { message: message.trim(), image_url: image });
  };

  return (
    <Modal title={`${verb} ${user.full_name || user.email}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-cw-text-2">{text}</p>
        <Field label="Message (optional)"><textarea rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} className="field" /></Field>
        {image ? (
          <div>
            <img src={image} alt="Attached" className="max-h-40 rounded-lg border border-cw-border" />
            <button type="button" onClick={() => setImage('')} className="mt-1 text-sm font-semibold text-red-700 underline">Remove picture</button>
          </div>
        ) : (
          <button type="button" onClick={() => input.current.click()} className="btn-ghost"><ImagePlus className="h-4 w-4" /> Attach a picture</button>
        )}
        <input ref={input} type="file" accept="image/*" onChange={chooseImage} className="hidden" />
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className={look}>{busy ? 'Working…' : button}</button>
        </div>
      </form>
    </Modal>
  );
}
