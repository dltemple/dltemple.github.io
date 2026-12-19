export function gaussian(seed) {
  function uniform() {
    seed = (16807 * seed) % 2147483647;
    return seed / 2147483647;
  }

  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}
