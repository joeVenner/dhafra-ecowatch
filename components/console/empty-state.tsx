import Image from "next/image";

const ART = {
  calm: { src: "/illustrations/empty-calm.webp", width: 900, height: 600 },
  review: { src: "/illustrations/empty-review.webp", width: 560, height: 560 },
} as const;

/** A quiet illustration with one line of text for lists that are empty (the good case). */
export function EmptyState({ art, text }: { readonly art: keyof typeof ART; readonly text: string }) {
  const image = ART[art];
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/60 p-6 text-center">
      <Image src={image.src} width={image.width} height={image.height} alt="" className="h-36 w-auto" />
      <p className="text-lg font-semibold">{text}</p>
    </div>
  );
}
