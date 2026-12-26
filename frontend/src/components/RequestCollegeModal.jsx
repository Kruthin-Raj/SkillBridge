import { useState, useEffect } from 'react';
import { CircleCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Field, Modal } from './ui';

/**
 * Modal component allowing prospective students to request access for unlisted colleges.
 * @author = kruthinraj
 * @date = 2026-10-17
 */

export default function RequestCollegeModal({ isOpen, onClose, initialEmail = '' }) {
  const [collegeName, setCollegeName] = useState('');
  const [collegeDomain, setCollegeDomain] = useState('');
  const [exampleEmail, setExampleEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  // Auto-extract domain when initialEmail changes
  useEffect(() => {
    if (initialEmail) {
      setExampleEmail(initialEmail);
      const parts = initialEmail.split('@');
      if (parts.length === 2 && parts[1]) {
        setCollegeDomain(parts[1].toLowerCase().trim());
      }
    }
  }, [initialEmail]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const cleanDom = collegeDomain.trim().toLowerCase().replace(/^@+/, '');
      const res = await api.colleges.requestAccess({
        college_name: collegeName.trim(),
        college_domain: cleanDom,
        example_email: exampleEmail.trim(),
        notes: notes.trim(),
      });

      setSuccessInfo(res);
    } catch (err) {
      setError(err.message || 'Failed to submit college request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSuccessInfo(null);
    setError('');
    onClose();
  };

  return (
    <Modal title="Ask us to add your college" onClose={handleClose}>
      {successInfo ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 font-bold"><CircleCheck className="h-5 w-5 text-cw-accent" aria-hidden="true" /> {successInfo.alreadyApproved ? 'Your college is already on SkillBridge' : 'Request received'}</p>
          <p className="text-sm text-cw-text-2">{successInfo.message}</p>
          <button type="button" onClick={handleClose} className="btn-primary">Done</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="College name"><input required value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="field" /></Field>
          <Field label="College email domain" hint="The part of your student email after the @"><input required autoCapitalize="none" placeholder="college.edu.in" value={collegeDomain.replace(/^@+/, '')} onChange={(e) => setCollegeDomain(e.target.value.toLowerCase().trim())} className="field" /></Field>
          <Field label="Your email" hint="We will write to you here when your college is added"><input type="email" required autoComplete="email" value={exampleEmail} onChange={(e) => setExampleEmail(e.target.value)} className="field" /></Field>
          <Field label="Anything else? (optional)"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="field" /></Field>
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Sending…' : 'Send request'}</button>
        </form>
      )}
    </Modal>
  );
}
