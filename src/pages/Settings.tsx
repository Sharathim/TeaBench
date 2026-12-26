import { LogOut, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { saveShop } from '../data/actions';
import { signOut } from '../data/auth';
import { useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { isDemo } from '../lib/firebase';
import { CURRENCIES, parseNumber } from '../lib/money';
import type { Shop } from '../lib/types';
import { NumberField, Segmented, TextField } from '../ui/fields';
import { useTheme } from '../ui/hooks';
import { PageHeader } from '../ui/layout';
import { PhotoPicker } from '../ui/PhotoPicker';
import { Logo } from '../ui/Shell';
import './settings.css';

type Details = Pick<Shop, 'name' | 'address' | 'phone' | 'taxId' | 'billNote' | 'logoUrl'>;

export default function Settings() {
  const { shop } = useShop();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="settings">
        <ShopDetails shop={shop} />
        <div className="settings-side">
          <Preferences shop={shop} />
          <Account />
        </div>
      </div>
    </>
  );
}

function ShopDetails({ shop }: { shop: Shop }) {
  const { uid } = useShop();
  const [form, setForm] = useState<Details>({
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    taxId: shop.taxId,
    billNote: shop.billNote,
    logoUrl: shop.logoUrl,
  });
  const [error, setError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const set = (key: keyof Details) => (value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === 'name') setError(undefined);
  };
  const changed = (Object.keys(form) as (keyof Details)[]).some((key) => form[key] !== shop[key]);

  return (
    <form
      className="card form-grid"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.name.trim()) {
          setError('Your shop needs a name.');
          return;
        }
        saveShop(uid, { ...form, name: form.name.trim() });
        showToast('Shop details saved');
      }}
    >
      <div>
        <h2>Shop details</h2>
        <p className="muted">These are printed on every bill.</p>
      </div>
      <PhotoPicker
        noun="logo"
        url={form.logoUrl}
        onChange={set('logoUrl')}
        onBusy={setUploading}
        preview={form.logoUrl ? <img className="logo-preview" src={form.logoUrl} alt="" /> : <Logo size={64} />}
      />
      <TextField label="Shop name" value={form.name} onChange={set('name')} error={error} maxLength={60} />
      <TextField label="Address" optional value={form.address} onChange={set('address')} maxLength={160} autoComplete="street-address" />
      <div className="form-pair">
        <TextField label="Phone" optional value={form.phone} onChange={set('phone')} type="tel" maxLength={24} autoComplete="tel" />
        <TextField label="GST number" optional value={form.taxId} onChange={set('taxId')} maxLength={24} />
      </div>
      <TextField label="Message at the bottom" optional value={form.billNote} onChange={set('billNote')} maxLength={120} />
      <button type="submit" className="btn btn-primary" disabled={!changed || uploading}>
        Save details
      </button>
    </form>
  );
}

/** These take effect as soon as they are changed. */
function Preferences({ shop }: { shop: Shop }) {
  const { uid } = useShop();
  const [theme, setTheme] = useTheme();
  const [alertAt, setAlertAt] = useState(String(shop.defaultAlertAt));
  return (
    <section className="card form-grid">
      <h2>Preferences</h2>
      <div className="setting">
        <span>Theme</span>
        <Segmented
          label="Theme"
          value={theme}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          onChange={setTheme}
        />
      </div>
      <div className="setting">
        <span>Receipt paper</span>
        <Segmented
          label="Receipt paper"
          value={String(shop.paper)}
          options={[
            { value: '58', label: '58 mm' },
            { value: '80', label: '80 mm' },
          ]}
          onChange={(value) => saveShop(uid, { paper: value === '58' ? 58 : 80 })}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="currency">
          Currency
        </label>
        <select id="currency" className="input" value={shop.currency} onChange={(event) => saveShop(uid, { currency: event.target.value })}>
          {CURRENCIES.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <NumberField
        label="Alert level for new items"
        value={alertAt}
        onChange={(value) => {
          setAlertAt(value);
          const level = parseNumber(value);
          if (level !== null && level >= 0) saveShop(uid, { defaultAlertAt: level });
        }}
        hint="You can set a different level on each item."
      />
    </section>
  );
}

function Account() {
  const { email, online } = useShop();
  const [asking, setAsking] = useState(false);

  if (isDemo) {
    return (
      <section className="card form-grid">
        <div>
          <h2>Demo mode</h2>
          <p className="muted">You are using sample data. To start for real, connect Firebase by following README.md.</p>
        </div>
        <button type="button" className="btn" onClick={() => void import('../data/demo').then(({ resetDemo }) => resetDemo())}>
          <RotateCcw size={18} /> Start the demo over
        </button>
      </section>
    );
  }
  return (
    <section className="card form-grid">
      <div>
        <h2>Account</h2>
        <p className="muted">Signed in as {email}</p>
      </div>
      {asking && !online ? (
        <p className="field-error">
          You are offline. Bills that have not been sent yet will wait on this device until you sign in here again.
        </p>
      ) : null}
      <button type="button" className="btn" onClick={() => (online || asking ? void signOut() : setAsking(true))}>
        <LogOut size={18} /> {asking && !online ? 'Sign out anyway' : 'Sign out'}
      </button>
    </section>
  );
}
