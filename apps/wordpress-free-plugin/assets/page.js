( function () {
	var form = document.getElementById( 'webseosc-run' );
	if ( ! form ) {
		return;
	}
	var say = document.getElementById( 'webseosc-say' );
	var button = form.querySelector( 'button' );
	form.addEventListener( 'submit', function ( event ) {
		event.preventDefault();
		var step = 0;
		var data = new FormData( form );
		data.append( 'action', 'webseosc_run' );
		data.append( '_ajax_nonce', webseosc.nonce );
		button.disabled = true;
		say.className = '';
		say.textContent = webseosc.steps[ 0 ];
		var timer = setInterval( function () {
			step = Math.min( step + 1, webseosc.steps.length - 1 );
			say.textContent = webseosc.steps[ step ];
		}, 5000 );
		function stop( text ) {
			clearInterval( timer );
			button.disabled = false;
			say.className = 'is-error';
			say.textContent = text;
		}
		fetch( webseosc.url, { method: 'POST', body: data, credentials: 'same-origin' } )
			.then( function ( r ) { return r.json(); } )
			.then( function ( r ) {
				if ( r && r.success ) {
					window.location.reload();
				} else {
					stop( r && typeof r.data === 'string' ? r.data : webseosc.lost );
				}
			} )
			.catch( function () { stop( webseosc.lost ); } );
	} );
}() );
