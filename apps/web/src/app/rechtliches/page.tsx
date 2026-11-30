import { pageMetadata } from '@/lib/site';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { OPERATOR, impressumIsComplete } from '@/lib/impressum';

export const metadata = pageMetadata(
  'Rechtliches',
  'Impressum, Datenschutz, Nutzungsbedingungen und Datenlizenzen.',
  '/rechtliches'
);

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function LegalPage() {
  const complete = impressumIsComplete();
  return (
    <div className="min-h-full bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-6 pb-20">
        <h1 className="text-[22px] font-semibold">Rechtliches</h1>
        <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-muted">
          Hier steht, wer diese Seite betreibt, was sie mit Daten macht, unter welchen Bedingungen
          sie genutzt werden kann und woher die Karten- und Statistikdaten stammen.
        </p>

        <nav className="mt-5 flex flex-wrap gap-2 text-[13px]">
          {[
            ['impressum', 'Impressum'],
            ['datenschutz', 'Datenschutz'],
            ['nutzung', 'Nutzungsbedingungen'],
            ['inhalte', 'Melden und Moderation'],
            ['daten', 'Daten und Lizenzen'],
            ['haftung', 'Haftung'],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-line bg-surface px-3 py-1.5 font-medium transition-colors hover:bg-subtle"
            >
              {label}
            </a>
          ))}
        </nav>

        {!complete && (
          <p className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-[13px] leading-relaxed">
            <b>Diese Seite ist noch nicht betriebsbereit</b>, weil im Impressum Platzhalter statt
            der Angaben des Betreibers stehen. Da § 5 DDG Namen und ladungsfähige Anschrift
            verlangt, darf der Dienst ohne sie nicht öffentlich erreichbar sein. Die Werte stehen
            in <code className="rounded bg-subtle px-1">apps/web/src/lib/impressum.ts</code>.
          </p>
        )}

        <div className="mt-5 space-y-4">
          <Section id="impressum" title="Impressum">
            <p>Angaben gemäß § 5 DDG:</p>
            <address className="not-italic leading-relaxed text-ink">
              {OPERATOR.name}
              <br />
              {OPERATOR.street}
              <br />
              {OPERATOR.city}
              <br />
              {OPERATOR.country}
            </address>
            <p>
              Kontakt: <span className="text-ink">{OPERATOR.email}</span>, wobei die Adresse zum
              Schutz vor Spam ausgeschrieben ist, oder über das Rückmeldeformular in der Fußzeile.
            </p>
            {OPERATOR.vatId && <p>Umsatzsteuer-Identifikationsnummer: {OPERATOR.vatId}</p>}
            {OPERATOR.responsibleForContent && (
              <p>Verantwortlich für den Inhalt: {OPERATOR.responsibleForContent}</p>
            )}
            <p>
              Diese Adresse ist zugleich die zentrale Kontaktstelle nach Artikel 12 des Gesetzes
              über digitale Dienste (DSA), mit der die Verständigung auf Deutsch und auf Englisch
              möglich ist.
            </p>
            <p>
              Dieses Angebot wird von einer Privatperson ohne Gewinnerzielungsabsicht betrieben.
              Weil weder Verträge über Waren oder Dienstleistungen geschlossen noch Entgelte
              erhoben werden, besteht keine Pflicht zur Teilnahme an einem
              Streitbeilegungsverfahren nach dem VSBG, und eine Teilnahme findet auch freiwillig
              nicht statt.
            </p>
          </Section>

          <Section id="datenschutz" title="Datenschutz">
            <p>
              Verantwortlich im Sinne der DSGVO ist der oben genannte Betreiber. Die Anwendung ist
              so gebaut, dass sie möglichst wenige Daten erhebt.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Nutzung ohne Konto</h3>
            <p>
              Das Zeichnen läuft vollständig im Browser, weil der Rechenkern als WebAssembly-Modul
              mit der Seite heruntergeladen wird, sodass Netzentwürfe, die nicht veröffentlicht
              werden, das Gerät nicht verlassen. Es gibt keine Tracking- oder Werbedienste, keine
              eingebetteten Schriftarten fremder Anbieter und keine Inhalte, die beim Aufruf von
              dritter Seite nachgeladen werden.
            </p>
            <p>
              Im lokalen Speicher des Browsers liegen das gewählte Erscheinungsbild, die zuletzt
              geöffnete Stadt, der eigene unveröffentlichte Entwurf mit seiner Ausgangsvorlage, der
              Vermerk, dass die Begrüßung bereits gezeigt wurde, der Zeitpunkt der letzten
              Rückmeldung und, nach einer Anmeldung, das Sitzungsmerkmal. Weil diese Angaben für die ausdrücklich gewünschte Funktion
              erforderlich sind (§ 25 Abs. 2 Nr. 2 TDDDG), gibt es hier kein Einwilligungsbanner.
              Sie lassen sich jederzeit über die Browsereinstellungen löschen.
            </p>
            <p>
              Beim ersten Aufruf der Startseite wird aus der Region, die der Hoster der IP-Adresse
              zuordnet, geschätzt, ob zuerst Hamburg oder Berlin gezeigt wird. Das Ergebnis, also
              nur der Name der Stadt, liegt bis zum Schließen des Browsers in einem Cookie, während
              die IP-Adresse dafür weder gespeichert noch an Dritte weitergegeben wird.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Reichweitenmessung</h3>
            <p>
              Damit sich abschätzen lässt, wie viele Menschen die Seite nutzen, zählt die
              Web-Analyse des Hosters Vercel die Seitenaufrufe. Sie setzt keine Cookies und legt
              nichts auf dem Gerät ab, sondern fasst Aufrufe desselben Tages über einen Hashwert
              aus IP-Adresse und Browserkennung zusammen, der nach 24 Stunden verworfen wird,
              sodass sich Besuche nicht über mehrere Tage hinweg verfolgen lassen. Ausgewertet
              werden lediglich zusammengefasste Angaben zu aufgerufenen Seiten, verweisenden
              Seiten, Ländern, Browsern, Betriebssystemen und Gerätearten (Art. 6 Abs. 1 lit. f
              DSGVO, berechtigtes Interesse an der Kenntnis, ob und wie das Angebot genutzt wird).
              Die öffentlich einsehbaren Summen zu Konten und Entwürfen stehen unter{' '}
              <Link className="underline" href="/statistik">
                Statistik
              </Link>
              .
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Beim Aufruf des Servers</h3>
            <p>
              Für Anmeldungen, Veröffentlichungen und Kommentare wird eine Programmschnittstelle
              angesprochen. Damit Missbrauch abgewehrt werden kann, werden IP-Adressen kurzzeitig
              in Zählern verarbeitet (Rechtsgrundlage Art. 6 Abs. 1 lit. f DSGVO, berechtigtes
              Interesse an einem funktionsfähigen Dienst), die nach spätestens 24 Stunden gelöscht
              werden.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Mit Konto</h3>
            <p>
              Ein Konto besteht aus einem selbstgewählten Nutzernamen und einem Passwort, das
              ausschließlich als Argon2-Hash abgelegt wird. Eine E-Mail-Adresse wird nicht erhoben
              und auch dann nicht gespeichert, wenn sie mitgeschickt wird. Rechtsgrundlage ist die
              Erfüllung des Nutzungsvertrags nach Art. 6 Abs. 1 lit. b DSGVO.
            </p>
            <p>
              Veröffentlichte Entwürfe, Stimmen und Kommentare sind öffentlich und mit dem
              Nutzernamen verknüpft, weil das der Zweck des Veröffentlichens ist. Wer das nicht
              möchte, hält den Entwurf privat.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Rückmeldungen</h3>
            <p>
              Wer über das Rückmeldeformular schreibt, schickt die gewählte Art, den Text, die Seite,
              auf der das Formular geöffnet wurde, und, nur wenn angegeben, eine Antwortadresse.
              Die Rückmeldung wird nicht mit einem Konto verknüpft, sondern unmittelbar aus dem
              Browser an den Formulardienst Web3Forms übermittelt, der sie per E-Mail an den
              Betreiber weiterleitet, damit sie gelesen und beantwortet werden kann (Art. 6 Abs. 1
              lit. f DSGVO). Web3Forms erhält dabei technisch bedingt auch die IP-Adresse des
              Browsers, während der Betreiber die E-Mails löscht, sobald sie erledigt sind, und
              spätestens nach zwölf Monaten. Im Browser wird lediglich der Zeitpunkt der letzten
              Rückmeldung gespeichert, damit nicht mehrere Meldungen in kurzer Folge abgeschickt
              werden.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Rechte</h3>
            <p>
              Es bestehen die Rechte auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung
              (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch
              (Art. 21) sowie ein Beschwerderecht bei einer Aufsichtsbehörde (Art. 77).
            </p>
            <p>
              Auskunft und Löschung sind in die Anwendung eingebaut, sodass sich unter{' '}
              <Link className="underline" href="/konto">
                Konto
              </Link>{' '}
              alle gespeicherten Daten als Datei herunterladen und das Konto samt Entwürfen und
              Kommentaren endgültig löschen lassen.
            </p>

            <h3 className="text-[14px] font-semibold text-ink">Auftragsverarbeiter</h3>
            <p>
              Der Betrieb erfolgt bei Dienstleistern für Hosting und Datenbank, mit denen Verträge
              zur Auftragsverarbeitung nach Art. 28 DSGVO bestehen. Welche das sind, steht in der
              Betriebsdokumentation des Projekts. Rückmeldungen laufen, wie oben beschrieben,
              zusätzlich über den Formulardienst Web3Forms. Soweit eine Verarbeitung außerhalb der EU
              erfolgt, geschieht dies auf Grundlage der Standardvertragsklauseln beziehungsweise
              eines Angemessenheitsbeschlusses.
            </p>
          </Section>

          <Section id="nutzung" title="Nutzungsbedingungen">
            <p>
              Die Nutzung ist unentgeltlich. Ein Anspruch auf Verfügbarkeit besteht nicht, sodass
              das Angebot jederzeit geändert oder eingestellt werden kann.
            </p>
            <p>
              Für selbst eingestellte Inhalte, also Entwürfe, Titel, Beschreibungen und Kommentare,
              bleiben die Rechte bei den Verfassenden. Mit dem Veröffentlichen wird dem Betreiber
              das einfache, unentgeltliche Recht eingeräumt, sie im Rahmen dieses Dienstes
              anzuzeigen, weiterzuverbreiten und in Vergleichs- und Vorschaubildern darzustellen.
              Wer einen Entwurf weiterbaut, veröffentlicht ein eigenes Werk und muss die Herkunft
              erkennbar lassen, was die Anwendung automatisch erledigt.
            </p>
            <p>
              Untersagt sind rechtswidrige Inhalte, Beleidigungen, personenbezogene Angaben Dritter,
              Werbung und Versuche, den Dienst zu überlasten oder Zugangsbeschränkungen zu umgehen.
            </p>
          </Section>

          <Section id="inhalte" title="Melden und Moderation">
            <p>
              Weil dieser Dienst von Nutzenden eingestellte Inhalte speichert, ist er ein
              Hostingdienst im Sinne des DSA. Jeder Entwurf lässt sich über die Schaltfläche
              „Melden“ auf seiner Seite melden (Art. 16 DSA), wobei die Meldung auch einen
              einzelnen Kommentar unter dem Entwurf benennen kann. Meldungen können auch formlos
              an die oben genannte Adresse gehen.
            </p>
            <p>
              Gemeldete Inhalte werden geprüft. Wird ein Inhalt entfernt oder unsichtbar geschaltet,
              erhält die einstellende Person, soweit sie erreichbar ist, eine Begründung und kann
              der Entscheidung formlos an derselben Adresse widersprechen.
            </p>
            <p>
              Eine allgemeine Überwachungspflicht besteht nicht (Art. 8 DSA, § 7 Abs. 2 DDG). Der
              Betreiber distanziert sich von rechtswidrigen Inhalten und entfernt sie unverzüglich,
              sobald er von ihnen Kenntnis erhält.
            </p>
          </Section>

          <Section id="daten" title="Daten und Lizenzen">
            <p>
              Netz, Stationen, Gewässer, Grünflächen und Straßen stammen aus{' '}
              <a className="underline" href="https://www.openstreetmap.org/copyright">
                OpenStreetMap
              </a>
              , © OpenStreetMap-Mitwirkende, lizenziert unter der{' '}
              <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/">
                Open Database License 1.0
              </a>{' '}
              (ODbL). Die daraus aufbereiteten Datensätze dieser Anwendung sind abgeleitete
              Datenbanken und stehen ihrerseits unter der ODbL. Sie liegen unter{' '}
              <a className="underline" href="/data/manifest.json">
                <code className="rounded bg-subtle px-1">/data/</code>
              </a>{' '}
              und können von dort bezogen
              werden.
            </p>
            <p>
              Einwohner- und Beschäftigtenzahlen für Hamburg stammen vom Statistikamt Nord, für
              Berlin vom Amt für Statistik Berlin-Brandenburg und aus dem Datenportal des Landes
              Berlin, jeweils unter{' '}
              <a className="underline" href="https://www.govdata.de/dl-de/by-2-0">
                Datenlizenz Deutschland Namensnennung 2.0
              </a>{' '}
              (dl-de/by-2-0).
            </p>
            <p>
              Der Quelltext dieser Anwendung steht unter der MIT-Lizenz, während für die Datensätze
              die oben genannten Lizenzen gelten.
            </p>
            <p>
              Liniennummern, Farben und Stationsnamen sind Angaben über das bestehende Netz. Marken
              und Kennzeichen der Verkehrsunternehmen und Verkehrsverbünde, die deren Inhabern
              zustehen, werden hier ausschließlich beschreibend verwendet.
            </p>
          </Section>

          <Section id="haftung" title="Haftung">
            <p>
              <b>Dies ist kein amtliches Angebot.</b> Es besteht keine Verbindung zu einem
              Verkehrsunternehmen, einem Verkehrsverbund oder einer Behörde, und das Angebot wird
              nicht in deren Auftrag betrieben.
            </p>
            <p>
              Alle Kennzahlen sind Schätzungen eines offenen Modells, das auf öffentlich
              verfügbaren Daten und dokumentierten Annahmen beruht. Sie ersetzen weder eine
              Nutzen-Kosten-Untersuchung nach dem Standardisierten Bewertungsverfahren, noch
              eignen sie sich als Grundlage für Investitionsentscheidungen. Für Richtigkeit,
              Vollständigkeit und Aktualität wird keine Gewähr übernommen.
            </p>
            <p>
              Für Inhalte verlinkter fremder Seiten sind deren Betreiber verantwortlich, wobei zum
              Zeitpunkt der Verlinkung keine Rechtsverstöße erkennbar waren.
            </p>
          </Section>
        </div>
      </main>
    </div>
  );
}
