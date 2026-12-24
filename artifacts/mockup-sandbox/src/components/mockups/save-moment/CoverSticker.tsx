import { COVER, Face, Phone } from "./_shared";

const stars = (n: number) => <span aria-label={`${n} stars`}><span className="text-[#d99a00]">{"★".repeat(n)}</span><span className="text-[#d8d2dc]">{"★".repeat(5 - n)}</span></span>;

export function CoverSticker() {
  return (
    <Phone>{(k) => (
      <div key={k} className="sm-rise absolute inset-x-0 bottom-0 z-10 rounded-t-[34px] border-t border-[#eadfd4] bg-[#fffdfa] px-6 pb-7 pt-3 shadow-[0_-14px_48px_rgba(35,18,60,.2)]">
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#ddd3ca]" />
        <div className="flex gap-5">
          <div className="relative shrink-0 self-start">
            <img src={COVER} alt="Fourth Wing" className="h-[150px] w-[100px] -rotate-3 rounded-xl object-cover shadow-lg" />
            <div className="sm-pop absolute -bottom-4 -right-5"><Face mood="wink" size={62} /></div>
          </div>
          <div className="flex-1 pt-1">
            <p className="sm-serif text-[28px] leading-[1.1] text-[#201530]">Well, this is awkward.</p>
            <div className="mt-4 space-y-1.5 text-[14px] font-semibold text-[#201530]">
              <p className="flex justify-between">You {stars(5)}</p>
              <p className="flex justify-between">Kendall {stars(2)}</p>
            </div>
          </div>
        </div>
        <button className="mt-7 h-12 w-full rounded-full bg-[#7c3aed] text-[14px] font-bold text-white">Start a conversation</button>
      </div>
    )}</Phone>
  );
}
