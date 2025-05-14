const http = require('http');
const url = require('url');
var qs = require('querystring');

//GET
// http.createServer(function form (req,res){
//     var path = url.parse(req.url).pathname;
//     var q = url.parse(req.url).query;
//     var name = qs.parse(q)['username'];
//     var password = qs.parse(q)['password'];
//     res.write('Your username is '+name+' and password is'+password);
//     res.end();
// }).listen('8000');
// console.log("Server is running at http://localhost:8000");

//POST
http.createServer(function (req, res){
    let d = '';
    req.on('data', function(chunk){
        d += chunk;
    });
    req.on('end', function(){
        qs1 = qs.parse(d)
        var name = qs1['username'];
        var password = qs1['password'];
        res.end(`Your username is ${name} and password is ${password}`);
    });
}).listen('8000');
console.log("Server is running at http://localhost:8000");

