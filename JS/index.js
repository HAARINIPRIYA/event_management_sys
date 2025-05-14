var data = localStorage.getItem('userStatus') || 0;
function getstart() {
    if (data == 1) {
        window.location.href = 'next.html';
    }
    else {
        alert('You Must Register..!');
    }
}


function register(){
    data=1;
    window.location.href='index.html';
}
