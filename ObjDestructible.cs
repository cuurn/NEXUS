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
    [Min(0.01f)] public float defaultDamageRadius = 0.45f;
    [Min(0f)] public float removalRadius = 0.12f;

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
        if (!ready || cells == null) return;
        Vector3 localPoint = transform.InverseTransformPoint(worldPoint);
        float localRadius = radius / Mathf.Max(0.0001f, MaxAbsScale(transform.lossyScale));
        Vector3 gridPoint = (localPoint - gridOrigin) / voxelSize;
        // The break radius detaches a small area; only the inner removal radius is deleted.
        float breakR = Mathf.Max(0.5f, localRadius / voxelSize);
        float deleteR = Mathf.Max(0f, (removalRadius / Mathf.Max(0.0001f, MaxAbsScale(transform.lossyScale))) / voxelSize);
        int ir = Mathf.CeilToInt(breakR);
        byte[,,] detachedCells = new byte[sx,sy,sz];
        int affected = 0;

        for (int x = Mathf.Max(0, Mathf.FloorToInt(gridPoint.x)-ir); x <= Mathf.Min(sx-1, Mathf.CeilToInt(gridPoint.x)+ir); x++)
        for (int y = Mathf.Max(0, Mathf.FloorToInt(gridPoint.y)-ir); y <= Mathf.Min(sy-1, Mathf.CeilToInt(gridPoint.y)+ir); y++)
        for (int z = Mathf.Max(0, Mathf.FloorToInt(gridPoint.z)-ir); z <= Mathf.Min(sz-1, Mathf.CeilToInt(gridPoint.z)+ir); z++) {
            if (cells[x,y,z] == 0) continue;
            Vector3 cellCenter = new Vector3(x+0.5f, y+0.5f, z+0.5f);
            float distanceSq = (cellCenter - gridPoint).sqrMagnitude;
            if (distanceSq > breakR * breakR) continue;

            cells[x,y,z] = 0;
            affected++;
            if (distanceSq > deleteR * deleteR)
                detachedCells[x,y,z] = 1;
        }

        if (affected == 0) return;
        RebuildAfterDamage(worldPoint, radius, detachedCells);
    }

    public void DamageAtWorldPosition(Vector3 worldPoint)
    {
        DamageAtWorldPosition(worldPoint, defaultDamageRadius);
    }

    private void RebuildAfterDamage(Vector3 hitPoint, float hitRadius, byte[,,] detachedCells)
    {
        // First spawn the loose material from the impact zone. The tiny inner core was deleted.
        List<List<Vector3Int>> looseParts = FindComponents(detachedCells);
        foreach (List<Vector3Int> part in looseParts) {
            if (part.Count >= minimumFragmentVoxels)
                SpawnFragment(part, hitPoint, hitRadius);
        }

        // Then check whether the remaining structure has any naturally disconnected sections.
        List<List<Vector3Int>> components = FindComponents(cells);
        if (components.Count == 0) {
            Destroy(gameObject);
            return;
        }

        components.Sort((a,b) => b.Count.CompareTo(a.Count));
        List<Vector3Int> main = components[0];
        byte[,,] mainCells = new byte[sx,sy,sz];
        foreach (Vector3Int p in main) mainCells[p.x,p.y,p.z] = 1;
        SetMainMesh(BuildVoxelMesh(mainCells, Vector3.zero));
        if (body != null) body.mass = Mathf.Max(0.01f, main.Count * massPerVoxel);

        for (int i = 1; i < components.Count; i++) {
            if (components[i].Count >= minimumFragmentVoxels)
                SpawnFragment(components[i], hitPoint, hitRadius);
        }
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
            fragmentExplosionForce, Mathf.Max(fragmentExplosionRadius, hitRadius * 2f));
    }

    private List<List<Vector3Int>> FindComponents(byte[,,] sourceCells)
    {
        bool[,,] seen = new bool[sx,sy,sz];
        List<List<Vector3Int>> result = new List<List<Vector3Int>>();
        for (int x=0; x<sx; x++)
        for (int y=0; y<sy; y++)
        for (int z=0; z<sz; z++) {
            if (sourceCells[x,y,z] == 0 || seen[x,y,z]) continue;
            List<Vector3Int> component = new List<Vector3Int>();
            Queue<Vector3Int> queue = new Queue<Vector3Int>();
            queue.Enqueue(new Vector3Int(x,y,z));
            seen[x,y,z] = true;
            while (queue.Count > 0) {
                Vector3Int p = queue.Dequeue();
                component.Add(p);
                foreach (Vector3Int d in Neighbours) {
                    Vector3Int n = p + d;
                    if (n.x < 0 || n.y < 0 || n.z < 0 || n.x >= sx || n.y >= sy || n.z >= sz) continue;
                    if (seen[n.x,n.y,n.z] || sourceCells[n.x,n.y,n.z] == 0) continue;
                    seen[n.x,n.y,n.z] = true;
                    queue.Enqueue(n);
                }
            }
            result.Add(component);
        }
        return result;
    }

    private Vector3 CellCenter(int x, int y, int z)
    {
        return gridOrigin + new Vector3((x+0.5f)*voxelSize, (y+0.5f)*voxelSize, (z+0.5f)*voxelSize);
    }

    private void RebuildMainMesh()
    {
        generatedMesh = BuildVoxelMesh(cells, Vector3.zero);
        SetMainMesh(generatedMesh);
    }

    private void SetMainMesh(Mesh mesh)
    {
        MeshFilter mf = GetComponent<MeshFilter>();
        mf.sharedMesh = mesh;
        if (meshCollider == null) meshCollider = GetComponent<MeshCollider>();
        if (meshCollider == null) meshCollider = gameObject.AddComponent<MeshCollider>();
        meshCollider.sharedMesh = null;
        meshCollider.convex = false;
        meshCollider.sharedMesh = mesh;
    }

    private Mesh BuildVoxelMesh(byte[,,] grid, Vector3 localOriginOffset)
    {
        List<Vector3> verts = new List<Vector3>();
        List<Vector3> normals = new List<Vector3>();
        List<int> tris = new List<int>();

        for (int x=0; x<sx; x++)
        for (int y=0; y<sy; y++)
        for (int z=0; z<sz; z++) {
            if (grid[x,y,z] == 0) continue;
            for (int f=0; f<6; f++) {
                Vector3Int n = new Vector3Int(x,y,z) + FaceDirections[f];
                if (n.x>=0 && n.y>=0 && n.z>=0 && n.x<sx && n.y<sy && n.z<sz && grid[n.x,n.y,n.z] != 0)
                    continue;

                int start = verts.Count;
                for (int c=0; c<4; c++) {
                    Vector3 p = CellCenter(x,y,z) + (FaceCorners[f,c] - Vector3.one*0.5f)*voxelSize - localOriginOffset;
                    verts.Add(p);
                    normals.Add(FaceNormals[f]);
                }
                tris.Add(start); tris.Add(start+1); tris.Add(start+2);
                tris.Add(start); tris.Add(start+2); tris.Add(start+3);
            }
        }

        Mesh mesh = new Mesh();
        mesh.name = "Voxelized OBJ";
        if (verts.Count > 65000) mesh.indexFormat = IndexFormat.UInt32;
        mesh.SetVertices(verts);
        mesh.SetNormals(normals);
        mesh.SetTriangles(tris, 0);
        mesh.RecalculateBounds();
        return mesh;
    }

    private Material GetVoxelMaterial()
    {
        if (voxelMaterial != null) return voxelMaterial;
        Material source = sourceRenderer != null ? sourceRenderer.sharedMaterial : null;
        if (source != null) return source;
        return new Material(Shader.Find("Standard"));
    }

    private static float MaxAbsScale(Vector3 s)
    {
        return Mathf.Max(Mathf.Abs(s.x), Mathf.Abs(s.y), Mathf.Abs(s.z), 0.0001f);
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
