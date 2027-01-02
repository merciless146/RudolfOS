const vm=require('vm'),k=vm.createContext({window:{},openPath(){}});vm.runInContext(require('fs').readFileSync('desktop/files25.js','utf8'),k);
const n=vm.runInContext('arcPlace({},"a".repeat(80)+".txt",false,[],{})[1]',k);process.exit(n.length<=60&&n.endsWith('.TXT')?0:1);
