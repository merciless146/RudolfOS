const vm=require('vm'),k=vm.createContext({});vm.runInContext(require('fs').readFileSync('desktop/blzplain164.js','utf8'),k);
process.exit(vm.runInContext('blzPlainQ({text:"sort"})===false&&blzPlainQ({text:"why is my wifi slow?"})===true',k)?0:1);
