export function ItemIcon({ icon }: { icon: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {icon === 'blade' && <><path d="m25 7 9-3-1 10-15 19-7-6L25 7Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="m9 27 14 10m-7-5-7 9" stroke="#294645" strokeWidth="5" strokeLinecap="round" /><path d="m25 14-9 13" stroke="#fff5d9" strokeWidth="2" /></>}
      {icon === 'shield' && <><path d="m24 5 16 7-2 17c-3 7-8 10-14 14-6-4-11-7-14-14L8 12l16-7Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="M24 11v24M14 18h20" stroke="#fff5d9" strokeWidth="3" /><circle cx="24" cy="24" r="5" fill="#294645" /></>}
      {icon === 'hammer' && <><path d="m30 17-16 25" stroke="#294645" strokeWidth="7" strokeLinecap="round" /><path d="m19 6 21 13-8 12-21-13 8-12Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="m19 11 15 9" stroke="#fff5d9" strokeWidth="3" /></>}
      {icon === 'tonic' && <><path d="M18 6h12v11c15 15 11 25-6 25S3 32 18 17V6Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="M17 7h14" stroke="#294645" strokeWidth="5" strokeLinecap="round" /><path d="M13 29q10 6 22 0" stroke="#fff5d9" strokeWidth="2" /><path d="M24 24v10m-5-5h10" stroke="#294645" strokeWidth="3" /></>}
      {icon === 'bomb' && <><path d="M27 14c-3-6 6-4 5-11" stroke="#294645" strokeWidth="3" /><path d="m31 4 7 1m-4-5 3 6" stroke="currentColor" strokeWidth="3" /><path d="M19 14h12v8c13 14 7 20-6 20S5 35 19 22v-8Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="m26 23-7 9h6l-2 7 9-11h-7l1-5Z" fill="#fff5d9" /></>}
      {icon === 'relic' && <><path d="m24 5 15 13-4 20-11 6-13-8-3-18L24 5Z" fill="currentColor" stroke="#294645" strokeWidth="2" /><path d="m24 5-7 18 7 21 6-20-6-19Zm-16 13 9 5 13 1 9-6" stroke="#fff5d9" strokeWidth="2" /></>}
    </svg>
  );
}
