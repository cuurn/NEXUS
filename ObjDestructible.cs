using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>
/// Converts a single closed OBJ mesh into a voxel grid at runtime.
/// Damage removes voxels; disconnected components become physics fragments.
/// Attach to the same GameObject as the imported OBJ MeshFilter/MeshRenderer.
/// </summary>
[DisallowMultipleComponent]
[RequireComponent(typeof(MeshFilter), typeof(MeshRenderer))]
public class ObjDestructible : MonoBehaviour
{
    [Header("Voxelization")]
    [Min(0.01f)] public float voxelSize = 0.15f;
    [Min(1000)] public int maxVoxelCells = 1000000;
    public bool voxelizeOnStart = true;

    [Header("Physics")]
    [Min(0.001f)] public float massPerVoxel = 0.08f;
    [Min(1)] public int minimumFragmentVoxels = 2;
    public Material voxelMaterial;
    public float fragmentExplosionForce = 2.5f;
    public float fragmentExplosionRadius = 2f;

    [Header("Damage")]
    [Min(0.01f)] public float defaultDamageRadius = 0.22f;
    [Min(0.01f)] public float surfaceDetachDepth = 0.18f;
    [Min(0.01f)] public float removalRadius = 0.07f;
    [Min(0.01f)] public float removalDepth = 0.10f;

    private byte[,,] cells;
    private Vector3 gridOrigin;
    private int sx, sy, sz;
    private MeshFilter sourceFilter;
    private MeshRenderer sourceRenderer;
    private MeshCollider meshCollider;
    private Rigidbody body;
    private Mesh generatedMesh;
    private bool ready;

    private static readonly Vector3Int[] Neighbours = {
        new Vector3Int(1,0,0), new Vector3Int(-1,0,0),
        new Vector3Int(0,1,0), new Vector3Int(0,-1,0),
        new Vector3Int(0,0,1), new Vector3Int(0,0,-1)
    };

    private static readonly Vector3[,] FaceCorners = {
        { new Vector3(1,0,0), new Vector3(1,1,0), new Vector3(1,1,1), new Vector3(1,0,1) },
        { new Vector3(0,0,1), new Vector3(0,1,1), new Vector3(0,1,0), new Vector3(0,0,0) },
        { new Vector3(0,1,0), new Vector3(0,1,1), new Vector3(1,1,1), new Vector3(1,1,0) },
        { new Vector3(0,0,1), new Vector3(0,0,0), new Vector3(1,0,0), new Vector3(1,0,1) },
        { new Vector3(0,0,1), new Vector3(1,0,1), new Vector3(1,1,1), new Vector3(0,1,1) },
        { new Vector3(0,0,0), new Vector3(0,1,0), new Vector3(1,1,0), new Vector3(1,0,0) }
    };

    private static readonly Vector3Int[] FaceDirections = {
        new Vector3Int(1,0,0), new Vector3Int(-1,0,0),
        new Vector3Int(0,1,0), new Vector3Int(0,-1,0),
        new Vector3Int(0,0,1), new Vector3Int(0,0,-1)
    };

    private static readonly Vector3[] FaceNormals = {
        Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back
    };

    private void Start()
    {
        if (voxelizeOnStart) Voxelize();
    }

    [ContextMenu("Voxelize OBJ")]
    public void Voxelize()
    {
        sourceFilter = GetComponent<MeshFilter>();
        sourceRenderer = GetComponent<MeshRenderer>();
        Mesh source = sourceFilter.sharedMesh;

        if (source == null) {
            Debug.LogError("ObjDestructible: MeshFilter has no mesh assigned.", this);
            return;
        }

        Bounds b = source.bounds;
        gridOrigin = b.min;
        sx = Mathf.Max(1, Mathf.CeilToInt(b.size.x / voxelSize));
        sy = Mathf.Max(1, Mathf.CeilToInt(b.size.y / voxelSize));
        sz = Mathf.Max(1, Mathf.CeilToInt(b.size.z / voxelSize));

        long total = (long)sx * sy * sz;
        if (total > maxVoxelCells) {
            Debug.LogError("Voxelization would create " + total + " sample cells. Increase Voxel Size or Max Voxel Cells.", this);
            return;
        }

        List<int> allTriangles = new List<int>();
        for (int sub = 0; sub < source.subMeshCount; sub++)
            allTriangles.AddRange(source.GetTriangles(sub));
        Vector3[] vertices = source.vertices;

        cells = new byte[sx, sy, sz];
        int filled = 0;
        // Test the center of each cell with a ray-parity point-inside-mesh test.
        for (int x = 0; x < sx; x++)
        for (int y = 0; y < sy; y++)
        for (int z = 0; z < sz; z++) {
            Vector3 p = gridOrigin + new Vector3((x + 0.5f) * voxelSize,
                                                  (y + 0.5f) * voxelSize,
                                                  (z + 0.5f) * voxelSize);
            if (IsInsideMesh(p, vertices, allTriangles)) {
                cells[x,y,z] = 1;
                filled++;
            }
        }

        if (filled == 0) {
            Debug.LogError("Voxelization found no inside cells. Check that the OBJ is a closed/watertight mesh and try a smaller Voxel Size.", this);
            cells = null;
            return;
        }

        if (sourceRenderer != null) sourceRenderer.enabled = false;
        body = GetComponent<Rigidbody>();
        if (body == null) body = gameObject.AddComponent<Rigidbody>();
        body.isKinematic = true;
        body.useGravity = false;
        body.mass = Mathf.Max(0.01f, filled * massPerVoxel);

        meshCollider = GetComponent<MeshCollider>();
        if (meshCollider == null) meshCollider = gameObject.AddComponent<MeshCollider>();
        meshCollider.convex = false;
        RebuildMainMesh();
        // The same MeshRenderer now draws the generated voxel mesh, so it must be enabled.
        if (sourceRenderer != null) sourceRenderer.enabled = true;
        ready = true;

        Debug.Log("Voxelized " + source.name + ": " + filled + " voxels, mass " +
                  (filled * massPerVoxel).ToString("0.##") + " kg. Grid: " + sx + " x " + sy + " x " + sz, this);
    }

    private bool IsInsideMesh(Vector3 point, Vector3[] vertices, List<int> triangles)
    {
        // Slightly angled ray reduces edge/vertex coincidences.
        Vector3 direction = new Vector3(1f, 0.000137f, 0.000271f).normalized;
        int intersections = 0;
        for (int i = 0; i + 2 < triangles.Count; i += 3) {
            if (RayTriangle(point, direction,
                vertices[triangles[i]], vertices[triangles[i+1]], vertices[triangles[i+2]], out float distance)
                && distance > 0.00001f)
                intersections++;
        }
        return (intersections & 1) == 1;
    }

    private bool RayTriangle(Vector3 origin, Vector3 dir, Vector3 a, Vector3 b, Vector3 c, out float distance)
    {
        distance = 0f;
        Vector3 e1 = b - a;
        Vector3 e2 = c - a;
        Vector3 h = Vector3.Cross(dir, e2);
        float det = Vector3.Dot(e1, h);
        if (det > -0.000001f && det < 0.000001f) return false;
        float inv = 1f / det;
        Vector3 s = origin - a;
        float u = inv * Vector3.Dot(s, h);
        if (u < 0f || u > 1f) return false;
        Vector3 q = Vector3.Cross(s, e1);
        float v = inv * Vector3.Dot(dir, q);
        if (v < 0f || u + v > 1f) return false;
        distance = inv * Vector3.Dot(e2, q);
        return distance > 0.000001f;
    }

    public void DamageAtWorldPosition(Vector3 worldPoint, float radius)
    {
        DamageAtWorldPosition(worldPoint, radius, -transform.forward);
    }

    public void DamageAtWorldPosition(Vector3 worldPoint, float radius, Vector3 worldNormal)
    {
        if (!ready || cells == null) return;

        float scale = MaxAbsScale(transform.lossyScale);
        Vector3 localPoint = transform.InverseTransformPoint(worldPoint);
        Vector3 localNormal = transform.InverseTransformDirection(worldNormal).normalized;
        if (localNormal.sqrMagnitude < 0.5f) localNormal = Vector3.forward;

        float breakRadius = Mathf.Max(voxelSize * 0.75f, radius / scale);
        float detachDepth = Mathf.Max(voxelSize, surfaceDetachDepth / scale);
        float deleteRadius = Mathf.Max(voxelSize * 0.35f, removalRadius / scale);
        float deleteDepth = Mathf.Max(voxelSize * 0.5f, removalDepth / scale);

        Vector3 gridPoint = (localPoint - gridOrigin) / voxelSize;
        int range = Mathf.CeilToInt((breakRadius + detachDepth) / voxelSize) + 1;
        int cx = Mathf.RoundToInt(gridPoint.x - 0.5f);
        int cy = Mathf.RoundToInt(gridPoint.y - 0.5f);
        int cz = Mathf.RoundToInt(gridPoint.z - 0.5f);

        byte[,,] detachedCells = new byte[sx,sy,sz];
        int detachedCount = 0;
        int removedCount = 0;

        for (int x = Mathf.Max(0,cx-range); x <= Mathf.Min(sx-1,cx+range); x++)
        for (int y = Mathf.Max(0,cy-range); y <= Mathf.Min(sy-1,cy+range); y++)
        for (int z = Mathf.Max(0,cz-range); z <= Mathf.Min(sz-1,cz+range); z++) {
            if (cells[x,y,z] == 0) continue;

            Vector3 cellLocal = CellCenter(x,y,z);
            Vector3 delta = cellLocal - localPoint;
            float depth = -Vector3.Dot(delta, localNormal);
            Vector3 planar = delta + localNormal * depth;
            float radialDistance = planar.magnitude;

            if (depth < -voxelSize * 0.25f || depth > detachDepth || radialDistance > breakRadius)
                continue;

            cells[x,y,z] = 0;
            detachedCells[x,y,z] = 1;
            detachedCount++;

            if (depth <= deleteDepth && radialDistance <= deleteRadius) {
                detachedCells[x,y,z] = 0;
                removedCount++;
            }
        }

        if (detachedCount == 0) return;

        List<Vector3Int> loosePart = new List<Vector3Int>();
        for (int x=0; x<sx; x++)
        for (int y=0; y<sy; y++)
        for (int z=0; z<sz; z++)
            if (detachedCells[x,y,z] != 0)
                loosePart.Add(new Vector3Int(x,y,z));

        if (loosePart.Count >= minimumFragmentVoxels)
            SpawnFragment(loosePart, worldPoint, radius);

        int remaining = GetRemainingVoxelCount();
        if (remaining == 0) {
            Destroy(gameObject);
            return;
        }

        // Rebuild only the surviving structure. Avoid a full connected-component search on every hit.
        SetMainMesh(BuildVoxelMesh(cells, Vector3.zero));
        if (body != null) body.mass = Mathf.Max(0.01f, remaining * massPerVoxel);
    }

    private void SpawnFragment(List<Vector3Int> part, Vector3 hitPoint, float hitRadius)
    {
        Vector3 centroid = Vector3.zero;
        foreach (Vector3Int p in part) centroid += CellCenter(p.x,p.y,p.z);
        centroid /= part.Count;

        byte[,,] partCells = new byte[sx,sy,sz];
        foreach (Vector3Int p in part) partCells[p.x,p.y,p.z] = 1;
        Mesh fragmentMesh = BuildVoxelMesh(partCells, centroid);
        if (fragmentMesh.vertexCount == 0) return;

        GameObject fragment = new GameObject("Voxel Fragment (" + part.Count + ")");
        fragment.transform.SetPositionAndRotation(transform.TransformPoint(centroid), transform.rotation);
        fragment.transform.localScale = transform.lossyScale;
        fragment.AddComponent<MeshFilter>().sharedMesh = fragmentMesh;
        MeshRenderer renderer = fragment.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = GetVoxelMaterial();

        VoxelChunk chunk = fragment.AddComponent<VoxelChunk>();
        chunk.Initialize(part.Count, massPerVoxel, hitPoint,
            fragmentExplosionForce, Mathf.Max(0.35f, hitRadius));
    }

    public int GetRemainingVoxelCount()
    {
        if (cells == null) return 0;
        int count = 0;
        for (int x=0; x<sx; x++)
        for (int y=0; y<sy; y++)
        for (int z=0; z<sz; z++)
            if (cells[x,y,z] != 0) count++;
        return count;
    }
}
