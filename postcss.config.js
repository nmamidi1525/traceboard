// Tailwind only processes this app's own CSS. Stylesheets shipped inside
// node_modules (for example @gradera/platform-sdk/shell/styles.css) are already
// built and use `@layer` without `@tailwind` directives, which Tailwind rejects.
export default (ctx = {}) => {
    const file =
        typeof ctx.file === 'string' ? ctx.file : (ctx.file?.dirname ?? ctx.resourcePath ?? '');
    const fromDependency = /node_modules/.test(String(file));
    return {
        plugins: fromDependency
            ? { autoprefixer: {} }
            : { tailwindcss: {}, autoprefixer: {} },
    };
};
