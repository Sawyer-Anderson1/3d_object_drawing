import * as THREE from 'three';
import { DEFAULT_SCENE_ID, getSceneDef } from './scenes/registry.js';
import { brush, onBrushChange } from './brushSettings.js';



function fromBufferGeometry( geometry ) {
    const scope = {
        vertices: [], faces: [], faceVertexUvs: [[]]
    };

    const index = geometry.index !== null ? geometry.index : undefined;
    const attributes = geometry.attributes;
    const position = attributes.position;
    const uv = attributes.uv;

    for ( let i = 0; i < position.count; i ++ ) {
        scope.vertices.push( new THREE.Vector3().fromBufferAttribute( position, i ) );
    }

    // face normal computation was originally performed
    // in computeFaceNormals(), inlined here for brevity
    const cb = new THREE.Vector3(), ab = new THREE.Vector3();

    function addFace( a, b, c, materialIndex ) {
        const vA = scope.vertices[ a ];
        const vB = scope.vertices[ b ];
        const vC = scope.vertices[ c ];
        cb.subVectors( vC, vB );
        ab.subVectors( vA, vB );
        cb.cross( ab );
        cb.normalize();

        const face = { a, b, c, materialIndex, normal: cb.clone() };
        scope.faces.push( face );

        if ( uv !== undefined ) {
            scope.faceVertexUvs[ 0 ].push([
                new THREE.Vector2().fromBufferAttribute( uv, a ),
                new THREE.Vector2().fromBufferAttribute( uv, b ),
                new THREE.Vector2().fromBufferAttribute( uv, c )
            ]);
        }
    }

    const groups = geometry.groups;
    if ( groups.length > 0 ) {
        for ( let i = 0; i < groups.length; i ++ ) {
            const group = groups[ i ];
            const start = group.start;
            const count = group.count;

            for ( let j = start, jl = start + count; j < jl; j += 3 ) {
                if ( index !== undefined ) {
                    addFace( index.getX( j ), index.getX( j + 1 ), index.getX( j + 2 ), group.materialIndex );
                } else {
                    addFace( j, j + 1, j + 2, group.materialIndex );
                }
            }
        }
    } else {
        if ( index !== undefined ) {
            for ( let i = 0; i < index.count; i += 3 ) {
                addFace( index.getX( i ), index.getX( i + 1 ), index.getX( i + 2 ) );
            }
        } else {
            for ( let i = 0; i < position.count; i += 3 ) {
                addFace( i, i + 1, i + 2 );
            }
        }
    }

    
    return scope;
}
/**
 * Owns the THREE.Scene, lighting, and the currently loaded paintable object.
 * Swapping scenes disposes the previous object's GPU resources.
 */
export class SceneManager {
    constructor(renderer, camera, canvas) {
        this.renderer = renderer;
	    this.camera = camera;
        this.cameraPosition = this.camera.position.clone();
        this.cameraUpdated = true;
        this.backfaceCulling = true;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1b1d22);
        
        this.camera.lookAt(this.scene.position);
        this.currentId = null;
        this.mesh = null;
        this.showChecker = false;
        
        // define canvas and context

        this.checkerTexture = this.createCheckerTexture();
        this.canvasTexture = this.createCanvasTexture();

        this.#addLights();
        
        this.referenceVector = new THREE.Vector3();

        // init orthographic camera
        // -------------------------------------------------
        this.aspectRatio = window.innerWidth / window.innerHeight;
        this.frustrum = 100;
        this.brushUnits = brush.size / this.frustrum / this.aspectRatio;
        this.orthoCam = new THREE.OrthographicCamera(this.aspectRatio*this.frustrum/-2, this.aspectRatio*this.frustrum/2, this.frustrum/2, this.frustrum/-2, 0, 148                                  
        );
        this.orthoCam.position.z = 50;
        this.orthoCam.lookAt(this.scene.position)


        // init cursor highlight
        // -------------------------------------------------
        this.cursor = null;
        this.initCursor();


        this.mesh = this.load(DEFAULT_SCENE_ID);
        this.meshInfo = fromBufferGeometry(this.mesh.geometry);
    }

    initCursor()
    {
        var cursorTexture = new THREE.Texture( undefined, THREE.UVMapping, THREE.MirroredRepeatWrapping, THREE.MirroredRepeatWrapping );
        var cursorMaterial = new THREE.MeshBasicMaterial( { map: cursorTexture, transparent: true } );
        var cursorGeometry = new THREE.PlaneGeometry( brush.size, brush.size, 1, 1 );
        
        this.cursor = new THREE.Mesh( cursorGeometry, cursorMaterial );
        this.cursor.position.copy( this.orthoCam.position );
        this.cursor.rotation.copy( this.orthoCam.rotation );
        this.scene.add( this.cursor );

        var canvasCursor = document.createElement( "canvas" );
        canvasCursor.width = canvasCursor.height = 128;
        var context = canvasCursor.getContext( "2d" );

        cursorTexture.image = canvasCursor;

        context.lineWidth = 8;
        context.strokeStyle = "rgba(0, 0, 0, 0.7)";

        context.clearRect( 0, 0, canvasCursor.width, canvasCursor.height );

        context.ellipse(
            canvasCursor.width/4, // x
            canvasCursor.height/4, // y
            canvasCursor.width/8 - context.lineWidth/8 - 1, // radiusX
            canvasCursor.height/8 - context.lineWidth/8 - 1, // radiusY
            0, // rotation
            0, // angle start
            Math.PI*2 // angle end
            );

        context.stroke();

        cursorTexture.needsUpdate = true;
    }

    update()
    {
        if (!this.camera.position.equals(this.cameraPosition))
			this.cameraUpdated = true;
		this.renderer.autoClear = false;
		this.renderer.render( this.scene, this.orthoCam );
    }

    #addLights() {
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f4b, 1.1));

        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(4, 5, 6);
        this.scene.add(key);

        const rim = new THREE.DirectionalLight(0x9db4ff, 0.8);
        rim.position.set(-5, 2, -4);
        this.scene.add(rim);
    }

    /** Builds a checkerboard texture so UV layout and stretching are visible. */
    createCheckerTexture(size = 512, squares = 16) {
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.canvas.height = size;
        this.ctx = this.canvas.getContext('2d');
        const cell = size / squares;
        for (let y = 0; y < squares; y++) {
            for (let x = 0; x < squares; x++) {
            this.ctx.fillStyle = (x + y) % 2 === 0 ? '#f2f2f2' : '#c9ccd3';
            this.ctx.fillRect(x * cell, y * cell, cell, cell);
            }
        }
        this.tex = new THREE.CanvasTexture(this.canvas);
        this.tex.colorSpace = THREE.SRGBColorSpace;
        this.tex.anisotropy = 8;
        return this.tex;
    }   

    createCanvasTexture(size = 4096) {
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.canvas.height = size;
        this.ctx = this.canvas.getContext('2d');
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

        this.tex = new THREE.CanvasTexture(this.canvas, THREE.UVMapping, THREE.MirroredRepeatWrapping, THREE.MirroredRepeatWrapping);
        this.tex.colorSpace = THREE.SRGBColorSpace;
        this.tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        return this.tex;
    }

    /** Replace the current object with the scene definition `id`. */
    load(id) {
        const def = getSceneDef(id);
        this.#disposeMesh();
        this.tex = this.showChecker ? this.checkerTexture : this.canvasTexture
        const material = new THREE.MeshStandardMaterial({
        // color: 0xffffff,
        roughness: 0.55,
        metalness: 0.05,
        map: this.tex,
        });
        this.mesh = new THREE.Mesh(def.createGeometry(), material);
        this.mesh.name = def.id;
        this.scene.add(this.mesh);
        this.currentId = def.id;
        return this.mesh;
    }

    setShowChecker(show) {
        this.showChecker = show;
        if (this.mesh) {
        this.mesh.material.map = show ? this.checkerTexture : this.canvasTexture;
        this.mesh.material.needsUpdate = true;
        }
    }

    #disposeMesh() {
        if (!this.mesh) return;
        this.scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose(); // shared checker texture is kept on purpose
        this.mesh = null;
    }

    resetVertices() {
		this.verticesDict = Array( this.meshInfo.vertices.length ).fill( undefined );
		this.cameraPosition.copy( this.camera.position );
		this.cameraUpdated = false;
	}

    fitCursorToCam()
    {
        this.cursor.position.copy( this.orthoCam.position );
        this.cursor.rotation.copy( this.orthoCam.rotation );
    }

    // drawing functions
	faceClip ( clip ) {
		this.ctx.beginPath();
		this.ctx.moveTo( clip[0].x * this.canvas.width, clip[0].y * this.canvas.height );
		this.ctx.lineTo( clip[1].x * this.canvas.width, clip[1].y * this.canvas.height );
		this.ctx.lineTo( clip[2].x * this.canvas.width, clip[2].y * this.canvas.height );
		this.ctx.closePath();
		this.ctx.clip();

	};

    faceDraw( vectors ) {

		var width = this.canvas.width;
		var height = this.canvas.height;
		var length = vectors.length / 2;

		this.ctx.fillStyle = brush.color;

		// move to the first point
		this.ctx.beginPath();
		this.ctx.moveTo( vectors[length-1].x * width, vectors[length-1].y * height );
        var i = 0;
		for (i = 0; i < length; i ++) {

		  this.ctx.quadraticCurveTo(
				vectors[ length + i ].x * width, // cp1.x
				vectors[ length + i ].y * height, // cp1.y
				vectors[ i ].x * width, // p2.x
				vectors[ i ].y * height // p2.y
			);

		}
		this.ctx.fill();

	};

    draw( faces ) {
        if ( ! this.ctx || ! faces ) return;
        var i = 0;
        for (i = 0; i < faces.length; ++i)
        {
            this.faceFunct(faces[i]);
        }
		this.tex.needsUpdate = true;

	};

    faceFunct(face)
    {


        this.ctx.save();

        this.faceClip( face.clip );
        this.faceDraw( face.vectors );

        this.ctx.restore();
    }

    startDraw()
    {
        this.draw(this.getDrawLocations())
    }

    // world-functions
	calculateClipVertex( vertex ) {

		var v1 = vertex.clone();
		this.mesh.localToWorld( v1 ); // local-space to world-space
		return v1.project( this.camera ); // world-space to clip-space;

	}

	getClipVertex( vertexID ) {

		if ( this.verticesDict[ vertexID ] ) return this.verticesDict[ vertexID ].clone().sub( this.referenceVector );

		this.verticesDict[ vertexID ] = this.calculateClipVertex( this.meshInfo.vertices[ vertexID ] );

		return this.verticesDict[ vertexID ];

	}

	faceIntersectsClip( clip, face ) {

	 var vA = this.getClipVertex( face.a );
	 var vB = this.getClipVertex( face.b );
	 var vC = this.getClipVertex( face.c );

	 if ( clip.intersectsTriangle( new THREE.Triangle( vA, vB, vC ) ) )  return true;
	 return false;

    }

	getDirectionFromCamera( x, y, origin ) {

		var v1 = new THREE.Vector3();

		v1.set( this.referenceVector.x + x, this.referenceVector.y + y * this.aspectRatio, 0.5 );
		v1.unproject( this.camera ).sub( origin );

		return v1.normalize();

	}

	getDirections( directions, origin ) {

		for ( var i = 0; i < 4; i++ ) {

			var sign = ( i < 2 ) ? 1 : -1;

			var x = ( i % 2) * sign * this.brushUnits;
			var y = ( (i+1) % 2) * sign * this.brushUnits;

			directions.push( this.getDirectionFromCamera( x, y, origin ) );

		}

		for ( var i = 0; i < 4; i++ ) {

			var x = ( ( (i%3) == 0 ) ? -1 : 1 ) * this.brushUnits;
			var y = ( ( i < 2 ) ? 1 : -1 ) * this.brushUnits;

			directions.push( this.getDirectionFromCamera( x, y, origin ) );

		}

	}

	getDrawLocations () {

		var point, node;
		var locations = [];
		var intersects = [];
		var directions = [];

		var ray = new THREE.Ray();
		var vA = new THREE.Vector3();
		var vB = new THREE.Vector3();
		var vC = new THREE.Vector3();
		var origin = new THREE.Vector3().setFromMatrixPosition( this.camera.matrixWorld );

		var faces = this.meshInfo.faces;
		var vertices = this.meshInfo.vertices;
		var uvs = this.meshInfo.faceVertexUvs[0];

		// set clip-space.
		var min = new THREE.Vector3( - this.brushUnits, - this.brushUnits*this.aspectRatio, - 0.1 );
		var max = new THREE.Vector3( + this.brushUnits, + this.brushUnits*this.aspectRatio, + this.camera.far );
		var clip = new THREE.Box3( min, max );

		// get brush vector directions from camera;
		this.getDirections( directions, origin );

		if ( this.cameraUpdated ) this.resetVertices();

		// get faces that intersect with mouse clip-space.
		for ( var i = 0; i < faces.length; i++ ) {

			var face = faces[i];
			var deltaAngle = this.getDirectionFromCamera( 0, 0, origin ).dot( face.normal );

			// skip - if doesn't appear on camera | update to include brush delta fov
			if ( this.backfaceCulling && deltaAngle >= 0  )  continue;

			if ( this.faceIntersectsClip( clip, face ) ) intersects.push(i);

		}

		// set draw locations for each intersecting face.
		for ( var i = 0; i < intersects.length; i++ ) {
			var uvclip = [];
			var vectors = [];

			// vertices in uv texture-space.
			for ( var k = 0; k < 3; k++ ) {
				node = uvs[ intersects[i] ][k].clone();
				this.mesh.material.map.transformUv( node );
				uvclip.push( node );
			}

			var face = faces[ intersects[i] ];

			this.mesh.localToWorld( vA.copy( vertices[ face.a ] ) );
			this.mesh.localToWorld( vB.copy( vertices[ face.b ] ) );
			this.mesh.localToWorld( vC.copy( vertices[ face.c ] ) );

			var plane = new THREE.Plane().setFromNormalAndCoplanarPoint( face.normal, vA );

			for ( var v = 0; v < directions.length; v++ ) {

				ray.set( origin, directions[v] );

				if ( ! ray.intersectsPlane( plane ) ) break;

				// find brush projected point in world-space.
				point = ray.intersectPlane( plane, new THREE.Vector3() );

				// bruch center in uv texture-space.
				var uv = THREE.Triangle.getInterpolation( point, vA, vB, vC, uvclip[0], uvclip[1], uvclip[2], new THREE.Vector2() );

				vectors.push( uv );

			}

			if ( vectors.length != 8 ) continue;

			var loc = { vectors: vectors, clip: uvclip };

			// push to list of canvas draw locations.
			locations.push( loc );

		}
        console.log(locations); 
		return locations;

	}


    onResize() {
        this.aspectRatio = window.innerWidth/window.innerHeight;
        this.brushUnits = brush.size / this.frustrum / this.aspectRatio;
        this.orthoCam.left = this.aspectRatio*this.frustrum/-2,   
        this.orthoCam.right = this.aspectRatio*this.frustrum/2,   
        this.orthoCam.top = this.frustrum/2,                 
        this.orthoCam.bottom = this.frustrum/-2,             
        this.orthoCam.updateProjectionMatrix();

        this.cameraUpdated = true;
    }

    updateBrush()
    {
        this.brushUnits = brush.size / this.frustrum / this.aspectRatio;
    }

    updateMousePos(e, renderer) {

		var rect = renderer.domElement.getBoundingClientRect();
		var array = [ ( e.clientX - rect.left ) / rect.width, ( e.clientY - rect.top ) / rect.height ];

		this.referenceVector.set( ( array[0] * 2 ) - 1, - ( array[1] * 2 ) + 1, 0 );
	}

    updateCursor() {

		this.cursor.position.copy( this.orthoCam.position );
		this.cursor.translateX( this.aspectRatio * this.referenceVector.x * 50 + 5);
		this.cursor.translateY( this.referenceVector.y * 50 - 5);

	}

    
}
