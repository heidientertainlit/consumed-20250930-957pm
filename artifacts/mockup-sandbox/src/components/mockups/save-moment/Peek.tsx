import { COVER, Face, Phone } from "./_shared";

export function Peek() {
  return (
    <Phone>{(k) => (
      <div key={k} className="sm-rise absolute inset-x-3 bottom-[76px]">
        <div className="sm-pop relative z-0 -mb-7 flex justify-center"><Face mood="love" size={92} /></div>
        <div className="relative z-10 rounded-[30px] border border-[#eadfd4] bg-[#fffdfa] px-6 pb-5 pt-6 text-center shadow-[0_14px_44px_rgba(35,18,60,.22)]">
          <p className="sm-serif text-[30px] leading-[1.1] text-[#201530]">This explains a lot.</p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            <img src={COVER} alt="" className="h-11 w-[30px] rounded-[5px] object-cover" />
            <p className="text-left text-[13px] leading-[1.35] text-[#6d6178]"><b className="block text-[#201530]">Fourth Wing</b>Added to Favorites</p>
          </div>
        </div>
      </div>
    )}</Phone>
  );
}
