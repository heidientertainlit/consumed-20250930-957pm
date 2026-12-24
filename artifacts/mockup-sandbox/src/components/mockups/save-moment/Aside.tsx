import { COVER, Face, Phone } from "./_shared";

export function Aside() {
  return (
    <Phone>{(k) => (
      <div key={k} className="sm-rise absolute inset-x-0 bottom-0 z-10 rounded-t-[34px] bg-white px-4 pb-7 pt-3 shadow-[0_-14px_48px_rgba(35,18,60,.2)]">
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#e3e0e8]" />
        <div className="flex items-start gap-5 pl-2 pr-1">
          <div className="mt-6 shrink-0"><Face mood="wink" size={56} /></div>
          <div className="relative min-w-0 flex-1 rounded-[22px] bg-[#f5f2fd] p-4">
            {/* soft tail: the bubble is the face talking */}
            <svg aria-hidden="true" viewBox="0 0 14 20" className="absolute -left-[12px] top-[34px] h-5 w-[14px] fill-[#f5f2fd]"><path d="M14 0C12 7 7 10 0 11c6 1 11 3 14 9z" /></svg>
            <p className="sm-serif text-[24px] leading-[1.12] text-[#201530]">You've established a boundary.</p>
            <div className="mt-3 flex items-center gap-3 border-t border-[#e5dff3] pt-3">
              <img src={COVER} alt="" className="h-14 w-[38px] shrink-0 -rotate-3 rounded-[5px] object-cover shadow" />
              <p className="text-[13px] leading-[1.4] text-[#6d6178]"><b className="block text-[#201530]">Fourth Wing</b>You gave it<span className="block text-[15px]"><span className="text-[#eab308]">★★</span><span className="text-[#d3ccdc]">★★★</span></span></p>
            </div>
          </div>
        </div>
      </div>
    )}</Phone>
  );
}
