export function GuildLogo() {
  return (
    <img
      className="guild-logo"
      src={import.meta.env.BASE_URL + 'brand/guild-bound.png'}
      width={1500}
      height={260}
      alt="Guild Bound"
      draggable={false}
    />
  )
}
