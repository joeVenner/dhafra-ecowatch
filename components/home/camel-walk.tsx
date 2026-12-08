import Image from "next/image";

/**
 * A camel strolls across a dune line between the hero and the numbers. Decorative only;
 * the global reduced-motion rule stops it in the middle of the strip.
 */
export function CamelWalk() {
  return (
    <div aria-hidden="true" className="camel-strip relative h-24 overflow-hidden">
      <div className="absolute inset-x-0 bottom-3 h-6 rounded-[100%] bg-[#ecd9ab]" />
      <div className="camel-walker absolute bottom-5">
        <Image src="/illustrations/camel.webp" width={480} height={352} alt="" className="camel-bob h-20 w-auto" />
      </div>
    </div>
  );
}
