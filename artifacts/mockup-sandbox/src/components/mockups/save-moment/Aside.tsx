import { COVER, Face, Phone } from "./_shared";

export function Aside() {
  return (
    <Phone>{(k) => (
      <div key={k} className="sm-rise absolute inset-x-3 bottom-[82px] flex items-end gap-2">
        <div className="sm-pop shrink-0"><Face mood="brow" size={68} /></div>
        <div className="min-w-0 flex-1 rounded-[26px] rounded-bl-[6px] border border-[#eadfd4] bg-[#fffdfa] p-5 shadow-[0_14px_44px_rgba(35,18,60,.22)]">
          <p className="sm-serif text-[25px] leading-[1.12] text-[#201530]">You've established a boundary.</p>
          <div className="mt-3 flex items-center gap-2.5 border-t border-[#f0e8df] pt-3">
            <img src={COVER} alt="" className="h-11 w-[30px] rounded-[5px] object-cover" />
            <p className="text-[13px] leading-[1.35] text-[#6d6178]"><b className="block text-[#201530]">Fourth Wing</b>You gave it <span className="text-[#d99a00]">★★</span><span className="text-[#d8d2dc]">★★★</span></p>
          </div>
        </div>
      </div>
    )}</Phone>
  );
}
