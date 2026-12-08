import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Send } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import Checkbox from '../components/ui/Checkbox';
import { Field, Input, Select } from '../components/ui/Field';

const gstTemplates = [
  { name: 'gst_bill_guj_1', language: 'gu' },
  { name: 'gst_bill_eng_1', language: 'en_US' },
];
const templateKey = ({ name, language }) => `${name}:${language}`;

export default function WhatsAppSettings() {
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [newTemplate, setNewTemplate] = useState('');
  const [newLanguage, setNewLanguage] = useState('en_US');
  useEffect(() => { api.get('/settings/whatsapp').then((r) => setF(r.data.data)); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const instantBroadcastTemplate = f?.provider === 'instantbroadcast' && f.templateName?.trim();
  const selectedTemplate = f?.templateName ? { name: f.templateName, language: f.templateLang } : null;
  const templates = [...new Map([
    ...(f?.templates || gstTemplates),
    ...(selectedTemplate ? [selectedTemplate] : []),
  ].map((template) => [templateKey(template), template])).values()];

  const selectTemplate = (event) => {
    const selected = templates.find((template) => templateKey(template) === event.target.value);
    setF({ ...f, templateName: selected?.name || '', templateLang: selected?.language || f.templateLang });
  };

  const addTemplate = () => {
    const name = newTemplate.trim();
    const language = newLanguage.trim();
    if (!/^[a-z0-9_]+$/.test(name) || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)) {
      toast.error('Enter the approved template name and language code, such as en_US or gu');
      return;
    }
    const template = { name, language };
    const available = templates.some((item) => templateKey(item) === templateKey(template));
    setF({ ...f, templates: available ? templates : [...templates, template], templateName: name, templateLang: language });
    setNewTemplate('');
  };

  const syncTemplates = async () => {
    setSyncing(true);
    try {
      const { data } = await api.get('/settings/whatsapp/templates');
      setF((current) => ({ ...current, templates: data.data }));
      toast.success(`Loaded ${data.data.length} approved templates`);
    } catch (err) {
      const message = err.response?.status === 404
        ? 'Template sync is unavailable. Restart the CRM API with the latest server code.'
        : errorMessage(err);
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  // Picking a known provider fills in how it expects the request.
  const pickProvider = (e) => {
    const provider = e.target.value;
    setF({ ...f, provider, ...(f.presets[provider] || {}) });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/settings/whatsapp', {
        ...f,
        ...(f.provider === 'instantbroadcast' ? { templates } : {}),
      });
      setF(data.data);
      toast.success(data.message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const { data } = await api.post('/settings/whatsapp/test', { phone: testPhone });
      toast.success(data.message);
    } catch (err) {
      toast.error(errorMessage(err), { duration: 8000 });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div>
      <PageHeader title="WhatsApp API" description="Provider used to send Monthly Reminders. Change the endpoint or key here if the provider changes them." />
      {!f ? <Spinner /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
          <form onSubmit={submit}>
            <Card className="grid gap-4 p-6 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium sm:col-span-2">
                <Checkbox checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
                Send reminders through the WhatsApp API
                <Badge tone={f.enabled && f.hasKey ? 'green' : 'zinc'}>{f.enabled && f.hasKey ? 'Connected' : 'Off — wa.me links'}</Badge>
              </label>
              <Field label="Provider">
                <Select value={f.provider} onChange={pickProvider}>
                  <option value="instantbroadcast">InstantBroadcast</option>
                  <option value="meta">WhatsApp Cloud API (Meta)</option>
                  <option value="custom">Other provider</option>
                </Select>
              </Field>
              <div />
              <Field label="Endpoint URL" required className="sm:col-span-2" hint={instantBroadcastTemplate ? 'Template API URL: https://api.instantbroadcast.in/api/v1/send_templet' : f.provider === 'meta' ? 'Replace PHONE_NUMBER_ID with your number ID from Meta' : 'The send-message URL from the provider'}>
                <Input noCapitalize value={f.endpoint} onChange={set('endpoint')} placeholder="https://..." />
              </Field>
              <Field label="API key / token" required className="sm:col-span-2" hint={f.hasKey ? `Saved key ${f.apiKeyMasked} — leave blank to keep it` : 'Not set yet'}>
                <Input type="password" autoComplete="off" value={f.apiKey} onChange={set('apiKey')} placeholder={f.hasKey ? 'Enter a new key to replace' : 'Paste the key'} />
              </Field>
              {instantBroadcastTemplate ? (
                <p className="text-xs text-zinc-500 sm:col-span-2">InstantBroadcast Template API sends the token and template fields in the JSON body.</p>
              ) : <>
              <Field label="Send key as">
                <Select value={f.authType} onChange={set('authType')}>
                  <option value="query">URL parameter (?token=...)</option>
                  <option value="bearer">Authorization: Bearer header</option>
                </Select>
              </Field>
              {f.authType === 'query' ? (
                <Field label="URL parameter name"><Input noCapitalize value={f.authParam} onChange={set('authParam')} placeholder="token" /></Field>
              ) : <div />}
              <Field label="Wrap message in key" hint="InstantBroadcast: messageObject · Meta: leave blank">
                <Input noCapitalize value={f.wrapKey} onChange={set('wrapKey')} placeholder="(none)" />
              </Field>
              <div />
              </>}
              {f.provider === 'instantbroadcast' ? (
                <>
                  <Field label="Approved template" className="sm:col-span-2" hint="The saved selection is used for test messages and Monthly Reminders. Use a template with the three reminder variables shown below.">
                    <Select value={selectedTemplate ? templateKey(selectedTemplate) : ''} onChange={selectTemplate}>
                      <option value="">Plain text</option>
                      {templates.map((template) => (
                        <option key={templateKey(template)} value={templateKey(template)}>{template.name} ({template.language})</option>
                      ))}
                    </Select>
                  </Field>
                  <div className="sm:col-span-2">
                    <Button type="button" variant="secondary" loading={syncing} disabled={!f.hasKey} onClick={syncTemplates}>Sync templates</Button>
                  </div>
                  <Field label="Add approved template" hint="Copy the exact name from InstantBroadcast">
                    <Input noCapitalize value={newTemplate} onChange={(event) => setNewTemplate(event.target.value)} placeholder="Template name" />
                  </Field>
                  <Field label="Template language">
                    <Input noCapitalize value={newLanguage} onChange={(event) => setNewLanguage(event.target.value)} placeholder="en_US" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Button type="button" variant="secondary" onClick={addTemplate} disabled={!newTemplate.trim()}>Add to dropdown</Button>
                  </div>
                </>
              ) : <>
              <Field label="Approved template name" hint="Needed for customers who haven't messaged you in 24 hours. Blank = plain text">
                <Input noCapitalize value={f.templateName} onChange={set('templateName')} placeholder="e.g. gst_bill_reminder" />
              </Field>
              <Field label="Template language" hint="e.g. en, en_US, hi, gu">
                <Input noCapitalize value={f.templateLang} onChange={set('templateLang')} />
              </Field>
              </>}
              <p className="text-xs text-zinc-500 sm:col-span-2">Template variables: {'{{1}}'} customer name · {'{{2}}'} pending bills · {'{{3}}'} bill month</p>
              <div className="sm:col-span-2"><Button type="submit" loading={saving}>Save</Button></div>
            </Card>
          </form>
          <Card className="h-fit p-6">
            <div className="text-sm font-medium">Send a test message</div>
            <p className="mt-1 text-xs text-zinc-500">Uses the saved settings — save first after a change.</p>
            <div className="mt-4 grid gap-3">
              <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Mobile number" inputMode="tel" />
              <Button type="button" icon={Send} loading={testing} disabled={!testPhone.trim()} onClick={test}>Send test</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
