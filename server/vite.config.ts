export default {build:{outDir:"dist",minify:true,lib:{entry:"src/index.ts",fileName:"index",formats:["es"]},rollupOptions:{external:/^(wasi|trailbase):.*/}}}
