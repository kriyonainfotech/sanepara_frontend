import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input, Select, Textarea } from '../components/ui/Field';

const requestTypes = [
  ['Complaint', 'Complaint / ફરિયાદ'],
  ['Application Status', 'Application Status Update / અપડેટ'],
  ['Document Request', 'Document Request / ડોક્યુમેન્ટ'],
  ['Correction / Changes', 'Correction / Changes'],
  ['Payment / Billing Query', 'Payment / Billing Query'],
  ['Other', 'Other Inquiry / અન્ય'],
];
const questionCard = 'rounded-xl border border-stone-200 bg-white p-5';

export default function SupportForm() {
  const submissionId = useRef(null);
  const [step, setStep] = useState(1);
  const [contact, setContact] = useState({ name: '', mobile: '' });
  const [category, setCategory] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [services, setServices] = useState(null);
  const [serviceError, setServiceError] = useState('');
  const [serviceRetry, setServiceRetry] = useState(0);
  const [details, setDetails] = useState('');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (step !== 2) return;
    const controller = new AbortController();
    axios.get('/support-queries/services', { baseURL: api.defaults.baseURL, signal: controller.signal })
      .then(({ data }) => { setServices(data.services); setServiceError(''); })
      .catch((err) => { if (!controller.signal.aborted) setServiceError(errorMessage(err)); });
    return () => controller.abort();
  }, [step, serviceRetry]);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting || submitted || !category || !serviceId) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    submissionId.current ||= crypto.randomUUID();
    setSubmitting(true);
    setError('');
    try {
      await axios.post('/support-queries/submit', { ...fields, ...contact, category, serviceId, submissionId: submissionId.current }, { baseURL: api.defaults.baseURL });
      setSubmitted(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="h-full overflow-y-auto bg-[#f6f4ee] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-lg space-y-3">
        <img src="/support-banner.png" width={551} height={146} alt="Sanepara and Company Customer Support & Request Form" className="block h-auto w-full rounded-xl" />
          {submitted ? (
            <Card className="p-5" role="status">
              <CheckCircle2 className="mb-3 h-8 w-8 text-emerald-700" />
              <h1 className="text-xl font-semibold">Request submitted</h1>
              <p className="mt-2 text-sm text-zinc-600">અમારી ટીમ તમારી વિનંતી તપાસશે અને આપેલા નંબર પર સંપર્ક કરશે.</p>
            </Card>
          ) : (
            <>
              <header className="rounded-xl border border-stone-200 border-t-4 border-t-[#989548] bg-white p-5">
                <h1 className="text-xl font-semibold text-zinc-900">SC Customer Support &amp; Request Form</h1>
                {step === 1 && (
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-zinc-800" lang="gu">
                    <p className="font-semibold" lang="en">Welcome to Sanepara and Company Customer Support!</p>
                    <p className="font-semibold">તમારી 👇</p>
                    <ol className="list-inside list-decimal">
                      <li>ફરિયાદ</li>
                      <li lang="en">Application Status Update</li>
                      <li lang="en">Document Request</li>
                      <li>અન્ય કોઈ પણ માહિતી</li>
                    </ol>
                    <p className="font-semibold">માટે આ Form ભરો.</p>
                    <p>અમારી Team તમારી Request ચકાસીને યોગ્ય Update / Response આપશે.</p>
                    <p className="font-semibold">કામ તમારું, ભાગ-દોડ સાનેપરા ની.</p>
                  </div>
                )}
                <p className="mt-3 text-xs text-zinc-500">{step === 1 ? 'Step 1 of 2 · Contact details' : 'Step 2 of 2 · Request details'}</p>
              </header>
              {step === 1 ? (
                <form key="contact" className="space-y-3" onSubmit={(event) => {
                  event.preventDefault();
                  if (!contact.name.trim()) return setError('Enter your name');
                  setError('');
                  setStep(2);
                }}>
                  <Field label="Name / નામ" required className={questionCard}><Input name="name" autoComplete="name" maxLength={100} required value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} /></Field>
                  <Field label="Mobile / WhatsApp Number" required className={questionCard}><Input name="mobile" type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required placeholder="10-digit mobile number" value={contact.mobile} onChange={(event) => setContact({ ...contact, mobile: event.target.value })} /></Field>
                  {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                  <Button type="submit">Next</Button>
                </form>
              ) : (
              <form key="request" className="space-y-3" onSubmit={submit}>
                <div className={questionCard}>
                  <Field label="Service Type / સર્વિસ પ્રકાર" required>
                    <Select value={serviceId} onChange={(event) => setServiceId(event.target.value)} disabled={!services?.length || submitting}>
                      <option value="">{services === null && !serviceError ? 'Loading services…' : 'Choose service'}</option>
                      {services?.map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}
                    </Select>
                  </Field>
                  {serviceError ? <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p role="alert" className="text-sm text-red-700">Could not load services.</p>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setServiceRetry((value) => value + 1)}>Retry</Button>
                  </div> : services?.length === 0 && <p className="mt-2 text-sm text-zinc-600">No active services are available.</p>}
                </div>
                <Field label="Request type / વિનંતીનો પ્રકાર" required className={questionCard}>
                  <Select value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="">Select request type</option>
                    {requestTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </Select>
                </Field>
                {category === 'Application Status' && <Field label="Application / reference number" className={questionCard}><Input name="reference" maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} /></Field>}
                <Field label="Describe your request / વિનંતીનું વર્ણન" required className={questionCard}><Textarea name="details" rows={4} maxLength={3000} required value={details} onChange={(event) => setDetails(event.target.value)} /></Field>
                <div hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" disabled={submitting} onClick={() => { setError(''); setStep(1); }}>Back</Button>
                  <Button type="submit" loading={submitting} disabled={!category || !services?.some((service) => service._id === serviceId)}>Submit request</Button>
                </div>
              </form>
              )}
            </>
          )}
      </div>
    </main>
  );
}
