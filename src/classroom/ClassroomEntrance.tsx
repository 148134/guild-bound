export function ClassroomEntrance({ onContinue, onBack }: { onContinue: () => void; onBack: () => void }) {
  return (
    <main className="app classroom-entrance" aria-labelledby="entrance-title">
      <div className="entrance-photo">
        <img
          src={`${import.meta.env.BASE_URL}maps/neighborhood/umtc-classroom-entrance.webp`}
          alt="UM Tagum College Visayan Campus, with its large red UMTC landmark and academic building behind the tropical trees"
          width={2048}
          height={1356}
          fetchPriority="high"
        />
      </div>
      <div className="entrance-toolbar">
        <h1 id="entrance-title">UMTC · Visayan Campus</h1>
        <div className="entrance-buttons">
          <button type="button" className="btn btn-ghost" onClick={onBack}>← Back</button>
          <button type="button" className="btn" onClick={onContinue}>Enter classrooms →</button>
        </div>
      </div>
    </main>
  )
}
