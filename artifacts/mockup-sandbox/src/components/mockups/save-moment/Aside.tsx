import { COVER, Face, Phone } from "./_shared";

export function Aside() {
  return (
    <Phone>{(k) => (
      <div key={k} className="sm-rise absolute inset-x-0 bottom-0 z-10 rounded-t-[34px] bg-white px-4 pb-7 pt-3 shadow-[0_-14px_48px_rgba(35,18,60,.2)]">
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#e3e0e8]" />
        <div className="flex items-start gap-4">
          <div className="mt-4 shrink-0"><Face mood="wink" size={58} /></div>
          <div className="relative min-w-0 flex-1 rounded-[24px] border-2 border-[#e6e1ee] bg-white p-4">
            {/* tail: the bubble is the face talking */}
            <span aria-hidden="true" className="absolute -left-[9px] top-[34px] h-4 w-4 rotate-45 border-b-2 border-l-2 border-[#e6e1ee] bg-white" />
            <p className="sm-serif text-[24px] leading-[1.12] text-[#201530]">You've established a boundary.</p>
            <div className="mt-3 flex items-center gap-3">
              <img src={COVER} alt="" className="h-12 w-8 shrink-0 -rotate-3 rounded-[5px] object-cover shadow" />
              <p className="text-[13px] leading-[1.35] text-[#6d6178]"><b className="block text-[#201530]">Fourth Wing</b>You gave it <span className="text-[#d99a00]">★★</span><span className="text-[#d8d2dc]">★★★</span></p>
            </div>
          </div>
        </div>
      </div>
    )}</Phone>
  );
}
