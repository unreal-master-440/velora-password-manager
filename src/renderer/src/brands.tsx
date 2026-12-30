import {
  siSteam,
  siTelegram,
  siDiscord,
  siNetflix,
  siGithub,
  siInstagram,
  siFacebook,
  siBinance,
  siApple,
  siX,
  siYoutube,
  siGmail,
  siTwitch,
  siFigma,
  siSpotify,
  siNotion,
  siVk,
  siReddit,
  siTiktok,
  siWhatsapp,
  siDropbox,
  siPaypal,
  siRoblox,
  siEpicgames,
  siBitbucket,
  siGitlab,
  siPinterest,
  siProton,
  siZoom,
  siProtonmail,
} from 'simple-icons'
const icons = [
  siSteam,
  siTelegram,
  siDiscord,
  siNetflix,
  siGithub,
  siInstagram,
  siFacebook,
  siBinance,
  siApple,
  siX,
  siYoutube,
  siGmail,
  siTwitch,
  siFigma,
  siSpotify,
  siNotion,
  siVk,
  siReddit,
  siTiktok,
  siWhatsapp,
  siDropbox,
  siPaypal,
  siRoblox,
  siEpicgames,
  siBitbucket,
  siGitlab,
  siPinterest,
  siProton,
  siZoom,
  siProtonmail,
]
const matches: Record<string, string> = {
  гугл: 'google',
  стим: 'steam',
  дискорд: 'discord',
  телеграм: 'telegram',
  вконтакте: 'vk',
  вк: 'vk',
  яндекс: 'yandex',
  twitter: 'x',
  эппл: 'apple',
  майкрософт: 'microsoft',
  тг: 'telegram',
}
const backgrounds: Record<string, string> = {
  github: '#232633',
  apple: '#222531',
  steam: 'linear-gradient(150deg,#111626,#1b75a6)',
  telegram: '#269edc',
  instagram: 'linear-gradient(35deg,#ffc34f,#ee295c,#873bdd)',
  netflix: '#11121a',
  spotify: '#12141b',
  notion: '#fff',
  x: '#08090b',
  binance: '#222326',
}
const colors: Record<string, string> = {
  google: '#fff',
  github: '#fff',
  netflix: '#f21c33',
  spotify: '#1ed760',
  notion: '#14151a',
  binance: '#f9bd12',
}
const shades = ['#8461df', '#2e81b6', '#a95184', '#248c81', '#bd6d3e', '#5672d5']
function Google() {
  return (
    <svg viewBox="0 0 24 24" fill="none">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86z" />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.57 10.57 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  )
}
export function Brand({ name, size = 30 }: { name: string; size?: number }) {
  const raw = name
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?/, '')
    .split(/[.\s/]/)[0]
  const key = matches[raw] || raw
  const icon = icons.find((i) => i.slug === key)
  let background =
    backgrounds[key] || (icon ? '#' + icon.hex : shades[(raw.charCodeAt(0) || 0) % shades.length])
  let content = icon ? (
    <svg viewBox="0 0 24 24" fill={colors[key] || 'white'}>
      <path d={icon.path} />
    </svg>
  ) : (
    [...raw][0]?.toUpperCase() || '?'
  )
  if (key === 'google') {
    background = '#fff'
    content = <Google />
  }
  if (key === 'yandex') {
    background = '#f33322'
    content = 'Я'
  }
  if (key === 'bybit') {
    background = '#232632'
    content = (
      <b style={{ fontSize: size * 0.49 }}>
        B<span style={{ color: '#ffb528' }}>I</span>
      </b>
    )
  }
  if (key === 'microsoft') {
    background = '#fff'
    content = (
      <svg viewBox="0 0 21 21">
        {['#f25022', '#7fba00', '#00a4ef', '#ffb900'].map((c, i) => (
          <rect key={c} x={(i % 2) * 11} y={~~(i / 2) * 11} width="10" height="10" fill={c} />
        ))}
      </svg>
    )
  }
  return (
    <span
      className="brand"
      aria-hidden
      style={{ width: size, height: size, borderRadius: size * 0.28, background, fontSize: size * 0.52 }}
    >
      {content}
    </span>
  )
}
