import React from 'react';

// Seconds since `since` (ms timestamp), ticking every 100 ms while mounted.
function useElapsed(since) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  return Math.max(0, (now - since) / 1000);
}

// Spinner + text (+ running seconds), so long waits never look frozen.
export default function Busy({ children, since = null }) {
  return (
    <span className="kit-busy" role="status">
      <span aria-hidden="true" className="kit-spinner" />
      {children}
      {since != null && <Elapsed since={since} />}
    </span>
  );
}

function Elapsed({ since }) {
  const s = useElapsed(since);
  return <span className="kit-elapsed">{`${s.toFixed(1)} 秒`}</span>;
}
