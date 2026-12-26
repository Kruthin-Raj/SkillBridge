import { useEffect, useState } from 'react';
import { Apple, Download as DownloadIcon, Monitor, Smartphone } from 'lucide-react';
import { PageHeading, Tabs } from '../components/ui';
import { api } from '../lib/api';
import { useIsDesktop } from '../lib/isDesktop';

/**
 * How to get SkillBridge on Windows, Android and iPhone.
 * @author = kruthinraj
 * @date = 2026-10-27
 */

const PLATFORMS = [
  { key: 'windows', label: 'Windows', icon: Monitor },
  { key: 'android', label: 'Android', icon: Smartphone },
  { key: 'ios', label: 'iPhone and iPad', icon: Apple },
];

function detect() {
  const agent = navigator.userAgent.toLowerCase();
  if (/android/.test(agent)) return 'android';
  return /iphone|ipad|ipod/.test(agent) ? 'ios' : 'windows';
}

function Steps({ title, items }) {
  return (
    <section className="card">
      <h2 className="text-lg font-bold">{title}</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-cw-text-2 marker:font-bold marker:text-cw-accent">{items.map((step) => <li key={step} className="pl-1">{step}</li>)}</ol>
    </section>
  );
}

export default function Download() {
  const isDesktop = useIsDesktop();
  const [platform, setPlatform] = useState(detect);
  const [version, setVersion] = useState('');
  useEffect(() => {
    api.download.getInfo().then((d) => setVersion(d?.version || '')).catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeading title="Get the app">The same SkillBridge account, on your computer or phone.{version && ` Version ${version}.`}</PageHeading>
      {isDesktop && <p className="card mb-5 font-semibold">You are already using the Windows app.</p>}
      <Tabs label="Your device" items={PLATFORMS} value={platform} onChange={setPlatform} />

      <div className="mt-6 space-y-4">
        {platform === 'windows' && (
          <>
            <section className="card">
              <h2 className="text-lg font-bold">SkillBridge for Windows 10 and 11</h2>
              <p className="mt-1 text-sm text-cw-text-2">A small app that opens SkillBridge in its own window. There is nothing to install.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href="/downloads/SkillBridge.exe" download className="btn-primary"><DownloadIcon className="h-4 w-4" /> Download for Windows</a>
                <a href="/downloads/SkillBridge-Windows.zip" download className="btn-ghost">Download as a .zip</a>
              </div>
            </section>
            <Steps
              title="If Windows or your browser shows a warning"
              items={['New apps without a paid certificate often get this warning. Only continue if you downloaded the file from this page.', 'In the browser’s download list, open the menu next to the file and choose Keep.', 'If Windows says it protected your PC, choose More info, then Run anyway.']}
            />
            <Steps title="Prefer not to download?" items={['Open SkillBridge in Chrome or Edge.', 'Choose the install icon at the right of the address bar.']} />
          </>
        )}
        {platform === 'android' && (
          <>
            <section className="card">
              <h2 className="text-lg font-bold">SkillBridge for Android</h2>
              <p className="mt-1 text-sm text-cw-text-2">For Android 8 or newer.</p>
              <a href="/downloads/SkillBridge.apk" download className="btn-primary mt-4"><DownloadIcon className="h-4 w-4" /> Download the APK</a>
            </section>
            <Steps title="Install the APK" items={['Open the downloaded file from your notifications or the Files app.', 'If your phone asks, allow your browser to install apps.', 'Choose Install.']} />
            <Steps title="Prefer not to download?" items={['Open SkillBridge in Chrome.', 'Open the menu and choose Install app or Add to Home screen.']} />
          </>
        )}
        {platform === 'ios' && <Steps title="Add SkillBridge to your home screen" items={['Open this website in Safari.', 'Choose the Share button, the square with an arrow pointing up.', 'Scroll down, choose Add to Home Screen, then Add.']} />}
      </div>
    </div>
  );
}
