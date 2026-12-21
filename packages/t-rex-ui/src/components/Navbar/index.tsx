import NavbarLayout from './Layout';
import NavbarContent from './Content';
import { BannerCMSTopBar } from '../BannerCMS';

export interface NavbarProps {
  heroImages?: { logo: string; title?: string };
  titleImages?: { light: string; dark: string };
  useLandingLogoDualVariant?: boolean;
  isAlgoliaActive?: boolean;
  isThemeSwitcherShown?: boolean;
}

export function Navbar({
  heroImages,
  titleImages,
  isAlgoliaActive = true,
  isThemeSwitcherShown = true,
  useLandingLogoDualVariant = false,
}: NavbarProps) {
  // The top bar is the navbar's sibling, so it scrolls away while the navbar
  // stays sticky, like Docusaurus's announcement bar.
  return (
    <>
      <BannerCMSTopBar />
      <NavbarLayout
        isAlgoliaActive={isAlgoliaActive}
        isThemeSwitcherShown={isThemeSwitcherShown}>
        <NavbarContent
          isThemeSwitcherShown={isThemeSwitcherShown}
          isAlgoliaActive={isAlgoliaActive}
          useLandingLogoDualVariant={useLandingLogoDualVariant}
          heroImages={heroImages}
          titleImages={titleImages}
        />
      </NavbarLayout>
    </>
  );
}
