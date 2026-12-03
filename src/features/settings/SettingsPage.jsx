import Settings from './Settings';
import ProfileSettings from './ProfileSettings';
import SalesChannelSettings from './SalesChannelSettings';
import DangerZone from './DangerZone';
import { DailySettings } from '../notifications/Notifications';
import { useShallow } from 'zustand/react/shallow';
import { useWorkspace } from '../../app/appStore';

export default function SettingsPage({ account }) {
  const { profile, profileStatus, setProfile, retryProfile, notify, setIncomingNotification } = useWorkspace(useShallow(state => ({
    profile: state.profile, profileStatus: state.profileStatus, setProfile: state.setProfile, retryProfile: state.retryProfile,
    notify: state.notify, setIncomingNotification: state.setIncomingNotification,
  })));
  return <>
    <ProfileSettings account={account} profile={profile} status={profileStatus}
      onSaved={setProfile} onRetry={retryProfile} />
    <SalesChannelSettings />
    <Settings signedIn={!!account} onTestToast={() => notify('Este es un aviso de prueba.')} onNotification={setIncomingNotification} />
    <DailySettings account={account} onQuote={setIncomingNotification} />
    <DangerZone account={account} />
  </>;
}
