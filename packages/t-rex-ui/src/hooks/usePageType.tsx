import { useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { usePluginData } from '@docusaurus/useGlobalData';

const THEME_PLUGIN_NAME = 'docusaurus-plugin-t-rex-ui-theme';

interface TRexUIThemeGlobalData {
  landingPage?: boolean;
}

const useLandingPageEnabled = (): boolean => {
  const data = usePluginData(THEME_PLUGIN_NAME) as
    | TRexUIThemeGlobalData
    | undefined;

  return data?.landingPage ?? true;
};

const usePageType = () => {
  const location = useLocation();
  const baseUrl = useBaseUrl('/');
  const landingPage = useLandingPageEnabled();
  const isRoot = location.pathname === baseUrl;

  return {
    isDocumentation:
      location.pathname.startsWith(`${baseUrl}docs`) ||
      (isRoot && !landingPage),
    isLanding: isRoot && landingPage,
  };
};

export default usePageType;
