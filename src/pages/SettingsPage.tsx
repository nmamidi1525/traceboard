import { useLocale } from '@gradera/platform-sdk/i18n';
import { Button, PageHeader, Surface } from '../components/ui';
import { useShellApi } from '../shell-api';

const THEMES = ['light', 'dark', 'system'] as const;
const LOCALES = [
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Español' },
] as const;

/**
 * Settings — the worked example of an EJECTED page.
 *
 * It is declared in `src/app.manifest.json` with `"component": "SettingsPage"`,
 * so it still gets its route, nav entry and icon from the manifest, but its
 * markup is hand-written here. Use this pattern when a page outgrows the block
 * vocabulary. It still builds only from src/components/ui, so it looks like
 * every generated page.
 */
export function SettingsPage() {
    const shellApi = useShellApi();
    const { locale, changeLocale } = useLocale();

    return (
        <div className="p-6" data-testid="settings-page">
            <PageHeader title="Settings" description="Appearance and language preferences." />

            <div className="flex flex-col gap-6">
                <Surface tone="raised" className="p-5">
                    <fieldset>
                        <legend className="text-sm font-semibold text-foreground">Theme</legend>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Stored under the same key the Global Shell reads, so the choice
                            follows you between standalone and embedded.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {THEMES.map((theme) => (
                                <Button
                                    key={theme}
                                    label={theme}
                                    variant={shellApi.theme === theme ? 'primary' : 'secondary'}
                                    aria-pressed={shellApi.theme === theme}
                                    onClick={() => shellApi.setTheme(theme)}
                                />
                            ))}
                        </div>
                    </fieldset>
                </Surface>

                <Surface tone="raised" className="p-5">
                    <fieldset>
                        <legend className="text-sm font-semibold text-foreground">Language</legend>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Changing the locale re-renders every registered i18n domain,
                            including the shell&apos;s own when embedded.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {LOCALES.map((option) => (
                                <Button
                                    key={option.code}
                                    label={option.label}
                                    variant={locale === option.code ? 'primary' : 'secondary'}
                                    aria-pressed={locale === option.code}
                                    onClick={() => changeLocale(option.code)}
                                />
                            ))}
                        </div>
                    </fieldset>
                </Surface>
            </div>
        </div>
    );
}
