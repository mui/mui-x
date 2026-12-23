export function createUseUtilityClasses<Classes extends { [K in keyof Classes]: string }>(
  componentClasses: Classes,
): (classes: Partial<Classes> | undefined) => Classes {
  return (classes: Partial<Classes> | undefined): Classes => {
    if (!classes) {
      return componentClasses;
    }

    const output = {} as Classes;
    for (const key in componentClasses) {
      if (Object.prototype.hasOwnProperty.call(componentClasses, key)) {
        const customClass = classes[key];
        output[key] = (
          customClass ? `${componentClasses[key]} ${customClass}` : componentClasses[key]
        ) as Classes[typeof key];
      }
    }
    return output;
  };
}
