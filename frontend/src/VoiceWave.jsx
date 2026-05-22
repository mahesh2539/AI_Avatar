export default function VoiceWave({
  active
}) {

  return (

    <div className="wave-container">

      {[...Array(20)].map((_, i) => (

        <div
          key={i}
          className={
            active
            ? "wave-bar active"
            : "wave-bar"
          }
          style={{
            animationDelay: `${i * 0.05}s`
          }}
        />

      ))}

    </div>

  );
}