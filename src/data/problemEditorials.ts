import { ProblemEditorial } from '../types/editorial';

/**
 * ============================================================================
 * Thought Trace — Curated Pedagogical Problem Editorials (Phase 20)
 * ============================================================================
 * Strictly verified, deterministic editorial debriefs for all 100 canonical
 * computer science problems. Provides students with canonical pattern breakdowns,
 * complexity trade-offs, language-neutral pseudocode, and boundary traps.
 */

export const PROBLEM_EDITORIALS: readonly ProblemEditorial[] = [
  // 1. Arrays & Hashing
  {
    problemId: 'prob_two_sum',
    canonicalApproachName: 'One-Pass Hash Map Complement Lookup',
    dsaPattern: 'Hash Table Complement',
    intuition:
      'Instead of checking every pair with nested loops in O(N^2), record previously seen numbers and their indices in a hash map. For each element x at index i, compute its required complement (target - x) and check if it already exists in the map.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Assumes O(1) average-time hash table insertions and lookups. In the worst case with hash collisions, lookup is O(N), but expected runtime is linear. Input array storage is excluded.',
    pseudocode: `function twoSum(nums, target):
    seenMap = empty HashMap() // value -> index
    for index i from 0 to length(nums) - 1:
        complement = target - nums[i]
        if complement in seenMap:
            return [seenMap[complement], i]
        seenMap[nums[i]] = i
    return []`,
    commonPitfalls: [
      'Using the same element twice (e.g. if target = 6 and nums[0] = 3, matching index 0 with itself). Storing elements only after checking complements prevents self-pairing.',
      'Assuming the input array is sorted and attempting two-pointer scanning without accounting for index preservation.',
      'Handling duplicate values incorrectly when creating a two-pass map up front.',
    ],
    alternativeTradeoffs:
      'Sorting first allows two-pointer traversal with O(1) auxiliary space, but increases time complexity to O(N log N) and loses original indices unless explicitly tracked with extra memory.',
  },
  {
    problemId: 'prob_contains_duplicate',
    canonicalApproachName: 'Hash Set Membership Checking with Early Exit',
    dsaPattern: 'Seen Set / Constant-Time Membership',
    intuition:
      'Traverse the sequence while maintaining a hash set of observed values. Before inserting the current integer, test whether it already exists in the set. If it does, a duplicate is immediately confirmed; otherwise, add it and continue.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Assumes O(1) average-case hash set insertion and membership testing. Space is proportional to unique elements, at most N.',
    pseudocode: `function containsDuplicate(nums):
    seen = empty HashSet()
    for num in nums:
        if num in seen:
            return true
        seen.add(num)
    return false`,
    commonPitfalls: [
      'Iterating through all elements without early exit upon discovering the first duplicate, which degrades best-case runtime.',
      'Comparing all pairs via nested loops resulting in O(N^2) time complexity, leading to Time Limit Exceeded on large inputs.',
    ],
    alternativeTradeoffs:
      'Sorting in-place achieves O(1) auxiliary space and O(N log N) time, which is advantageous in severely memory-constrained embedded environments.',
  },
  {
    problemId: 'prob_valid_anagram',
    canonicalApproachName: 'Character Frequency Counting via Fixed-Size Array',
    dsaPattern: 'Frequency Counting / Fixed-Size Alphabet Buffer',
    intuition:
      'Two strings are anagrams if and only if they possess identical lengths and identical character frequency distributions. Increment counts for the first string and decrement for the second; all counts must conclude at exactly zero.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Assumes a fixed lowercase English alphabet size |Sigma| = 26. For arbitrary Unicode input, auxiliary space scales to O(U) where U is the number of distinct Unicode codepoints.',
    pseudocode: `function isAnagram(s, t):
    if length(s) != length(t):
        return false
    counts = array of size 26 initialized to 0
    for i from 0 to length(s) - 1:
        counts[s[i] - 'a'] = counts[s[i] - 'a'] + 1
        counts[t[i] - 'a'] = counts[t[i] - 'a'] - 1
    for count in counts:
        if count != 0:
            return false
    return true`,
    commonPitfalls: [
      'Omitting the initial string length inequality check, which allows unequal length strings to consume unnecessary processing.',
      'Sorting both strings (O(N log N)) when a linear O(N) frequency count array is faster and uses constant auxiliary space.',
    ],
  },
  {
    problemId: 'prob_valid_palindrome',
    canonicalApproachName: 'Inward Two-Pointer Traversal with In-Place Character Filtering',
    dsaPattern: 'Converging Two Pointers',
    intuition:
      'Place left and right pointers at the opposite ends of the string. Advance the left pointer forward past non-alphanumeric characters, and retreat the right pointer backward. Compare characters case-insensitively; if any mismatch occurs, it cannot be a palindrome.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'In-place pointer scanning operates directly on the input string without allocating a filtered intermediate string copy.',
    pseudocode: `function isPalindrome(s):
    left = 0
    right = length(s) - 1
    while left < right:
        while left < right and not isAlphaNumeric(s[left]):
            left = left + 1
        while left < right and not isAlphaNumeric(s[right]):
            right = right - 1
        if toLowerCase(s[left]) != toLowerCase(s[right]):
            return false
        left = left + 1
        right = right - 1
    return true`,
    commonPitfalls: [
      'Filtering the entire string into a new cleaned string before checking, which allocates unnecessary O(N) auxiliary memory.',
      'Failing to verify bounds (left < right) inside inner while-loops that skip non-alphanumeric characters, risking index out-of-bounds.',
    ],
  },
  {
    problemId: 'prob_two_sum_ii',
    canonicalApproachName: 'Converging Two-Pointer Sum Check on Sorted Array',
    dsaPattern: 'Sorted Sequence Two Pointers',
    intuition:
      'Leverage the sorted order invariant. Start with pointers at the extreme ends. If their sum is strictly less than target, the smaller value cannot pair with any remaining candidate, so advance left. If the sum exceeds target, decrement right.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Requires the input array to be pre-sorted in non-decreasing order. Guarantees exactly one valid 1-indexed solution.',
    pseudocode: `function twoSumSorted(numbers, target):
    left = 0
    right = length(numbers) - 1
    while left < right:
        currentSum = numbers[left] + numbers[right]
        if currentSum == target:
            return [left + 1, right + 1] // 1-indexed output
        else if currentSum < target:
            left = left + 1
        else:
            right = right - 1
    return []`,
    commonPitfalls: [
      'Forgetting that the problem specifies 1-indexed result indices (adding 1 to 0-indexed positions).',
      'Using an O(N) auxiliary hash map when the pre-sorted invariant enables an optimal O(1) space two-pointer solution.',
    ],
  },
  {
    problemId: 'prob_best_time_stock',
    canonicalApproachName: 'Single-Pass Dynamic Minimum Tracking',
    dsaPattern: 'Running Minimum / Greedy Optimization',
    intuition:
      'To maximize profit, an optimal sell on day i must pair with the minimum price observed on or before day i. Maintain the running minimum purchase price as you iterate and evaluate potential profit at each step.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single transaction permitted (buy must strictly precede sell). Cannot sell before buying.',
    pseudocode: `function maxProfit(prices):
    if length(prices) == 0:
        return 0
    minPrice = prices[0]
    maxProfit = 0
    for price in prices:
        if price < minPrice:
            minPrice = price
        else:
            profit = price - minPrice
            if profit > maxProfit:
                maxProfit = profit
    return maxProfit`,
    commonPitfalls: [
      'Selling before buying by computing max(prices) - min(prices) without respecting temporal index order.',
      'Using nested O(N^2) loops comparing all day pairs, which times out on 10^5 elements.',
    ],
  },
  {
    problemId: 'prob_max_avg_subarray',
    canonicalApproachName: 'Fixed-Size Sliding Window Accumulator',
    dsaPattern: 'Fixed-Window Sum',
    intuition:
      'The average of k contiguous elements is maximized when their sum is maximized. Compute the initial sum of the first k elements. As the window slides one position right, add the incoming element and subtract the outgoing element in O(1) time.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Window length k is fixed and satisfies 1 <= k <= N. Integer arithmetic used for sum; floating point division applied once at the conclusion.',
    pseudocode: `function findMaxAverage(nums, k):
    windowSum = 0
    for i from 0 to k - 1:
        windowSum = windowSum + nums[i]
    maxSum = windowSum
    for i from k to length(nums) - 1:
        windowSum = windowSum + nums[i] - nums[i - k]
        if windowSum > maxSum:
            maxSum = windowSum
    return maxSum / k`,
    commonPitfalls: [
      'Recomputing the sum of k elements from scratch at each index in O(k), leading to O(N * k) time complexity.',
      'Performing division by k inside the loop on each step instead of computing max sum and dividing once at the end.',
    ],
  },
  {
    problemId: 'prob_valid_parentheses',
    canonicalApproachName: 'LIFO Stack with Matching Bracket Lookup',
    dsaPattern: 'Bracket Matching Stack',
    intuition:
      'The most recently opened bracket must be the first one closed. Push opening brackets onto a LIFO stack. When a closing bracket arrives, verify that the stack is non-empty and that the top bracket matches the expected pair, then pop.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Stack auxiliary space is O(N) in the worst case (e.g. all opening brackets "((((("). Excludes input string storage.',
    pseudocode: `function isValid(s):
    if length(s) % 2 != 0:
        return false
    stack = empty Stack()
    mapping = {')': '(', '}': '{', ']': '['}
    for char in s:
        if char in mapping:
            if stack.isEmpty() or stack.pop() != mapping[char]:
                return false
        else:
            stack.push(char)
    return stack.isEmpty()`,
    commonPitfalls: [
      'Attempting to pop from an empty stack when a closing bracket appears with no preceding opening brackets.',
      'Returning true after the loop without verifying that the stack is completely empty (e.g. string "(()" leaves one unmatched bracket).',
      'Odd-length strings can never be valid; checking length % 2 != 0 provides an immediate early exit.',
    ],
  },
  {
    problemId: 'prob_min_stack',
    canonicalApproachName: 'Companion Monotonic Min Stack',
    dsaPattern: 'Invariant-Preserving Parallel Stack',
    intuition:
      'To retrieve the minimum element in O(1) time without scanning, record the minimum observed so far at each depth level. Maintain a secondary stack where each entry represents the minimum value at that exact stack height.',
    timeComplexity: 'O(1) for all operations (push, pop, top, getMin)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Each push adds an element to the primary stack and the running minimum to the auxiliary min-stack. Pop removes from both in lockstep.',
    pseudocode: `class MinStack:
    mainStack = empty Stack()
    minStack = empty Stack()

    function push(val):
        mainStack.push(val)
        if minStack.isEmpty() or val <= minStack.peek():
            minStack.push(val)
        else:
            minStack.push(minStack.peek())

    function pop():
        mainStack.pop()
        minStack.pop()

    function top():
        return mainStack.peek()

    function getMin():
        return minStack.peek()`,
    commonPitfalls: [
      'Using a single scalar variable for min; when the minimum element is popped, the previous minimum cannot be recovered without an O(N) scan.',
      'Popping from the main stack while forgetting to synchronize the min-stack.',
    ],
  },
  {
    problemId: 'prob_binary_search',
    canonicalApproachName: 'Iterative Interval Halving',
    dsaPattern: 'Monotonic Search Space Halving',
    intuition:
      'Because the array is sorted, comparing target with the midpoint immediately eliminates half of the remaining search space. If target matches mid, return its index; if target is smaller, search the left half; otherwise search the right half.',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Input array must be strictly sorted in ascending order. Iterative implementation uses zero call stack frames.',
    pseudocode: `function search(nums, target):
    left = 0
    right = length(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2 // Avoids 32-bit integer overflow
        if nums[mid] == target:
            return mid
        else if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    commonPitfalls: [
      'Using left < right instead of left <= right, which fails to inspect single-element intervals.',
      'Midpoint overflow with (left + right) // 2 in languages with fixed integer bit widths; prefer left + (right - left) // 2.',
      'Failing to update pointers to mid + 1 or mid - 1, leading to an infinite loop.',
    ],
  },
  {
    problemId: 'prob_reverse_linked_list',
    canonicalApproachName: 'Iterative Three-Pointer Pointer Redirection',
    dsaPattern: 'In-Place Pointer Manipulation',
    intuition:
      'Traverse the linked list while redirecting each node’s next pointer backward toward its predecessor. Keep track of the previous node, current node, and temporary next node so the forward link is not severed before traversal.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Operates in-place on existing list nodes. Iterative approach uses O(1) auxiliary memory; recursive reversal requires O(N) call stack frames.',
    pseudocode: `function reverseList(head):
    prev = null
    curr = head
    while curr is not null:
        nextTemp = curr.next
        curr.next = prev
        prev = curr
        curr = nextTemp
    return prev // New head of reversed list`,
    commonPitfalls: [
      'Overwriting curr.next before saving it in a temporary variable, severing the link to the rest of the list.',
      'Returning curr instead of prev after the while loop terminates (curr is null; prev is the new head).',
    ],
  },
  {
    problemId: 'prob_invert_binary_tree',
    canonicalApproachName: 'Recursive Depth-First Traversal Child Swapping',
    dsaPattern: 'Tree DFS Divide & Conquer',
    intuition:
      'Inverting a tree requires inverting every sub-branch recursively. At each node, swap its left and right pointers, then recursively invoke the inversion procedure on both subtrees.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is the height of the tree. Auxiliary memory corresponds to the call stack: O(log N) for a balanced tree, O(N) for a skewed tree.',
    pseudocode: `function invertTree(root):
    if root is null:
        return null
    temp = root.left
    root.left = invertTree(root.right)
    root.right = invertTree(temp)
    return root`,
    commonPitfalls: [
      'Overwriting root.left with invertTree(root.right) before saving root.left, causing the left branch to be overwritten twice.',
      'Omitting the base case check for null root, causing a null dereference error on leaf children.',
    ],
  },
  {
    problemId: 'prob_max_depth_tree',
    canonicalApproachName: 'Post-Order Depth-First Search Recursion',
    dsaPattern: 'Bottom-Up Tree Reduction',
    intuition:
      'The maximum depth of a binary tree rooted at node is 1 plus the maximum depth between its left and right subtrees. Base case: an empty subtree (null) has depth 0.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'Every node is visited exactly once. Auxiliary space is bounded by the recursion stack depth, where H is tree height.',
    pseudocode: `function maxDepth(root):
    if root is null:
        return 0
    leftDepth = maxDepth(root.left)
    rightDepth = maxDepth(root.right)
    return 1 + max(leftDepth, rightDepth)`,
    commonPitfalls: [
      'Confusing tree depth (edges from root) with node height (nodes on longest root-to-leaf path). The standard definition counts nodes on the path.',
      'Iterative BFS alternative is O(W) space where W is max tree width; both are valid, but DFS is more concise.',
    ],
  },
  {
    problemId: 'prob_validate_bst',
    canonicalApproachName: 'Range-Bounded Depth-First Search',
    dsaPattern: 'BST Subtree Invariant Validation',
    intuition:
      'It is insufficient to check that root.left.val < root.val < root.right.val locally; every node in the left subtree must be strictly less than root.val, and every node in the right subtree strictly greater. Enforce explicit valid (low, high) bounds that narrow with each recursive descent.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'Auxiliary memory is bounded by tree height H on call stack. Initial bounds are (-infinity, +infinity).',
    pseudocode: `function isValidBST(root):
    return validate(root, -infinity, +infinity)

function validate(node, low, high):
    if node is null:
        return true
    if node.val <= low or node.val >= high:
        return false
    return validate(node.left, low, node.val) and validate(node.right, node.val, high)`,
    commonPitfalls: [
      'Only comparing parent with immediate children, allowing values like 3 to appear in the left subtree of 5 when it should be invalid.',
      'Using <= or >= instead of strict inequalities; a valid BST forbids duplicate keys.',
      'Integer overflow when using 32-bit INT_MIN / INT_MAX as initial bounds; use 64-bit infinity or null sentinels.',
    ],
  },
  {
    problemId: 'prob_number_of_islands',
    canonicalApproachName: 'Grid Breadth/Depth-First Search with In-Place Sinking',
    dsaPattern: 'Connected Components on 2D Matrix',
    intuition:
      'Iterate through every cell in the m x n grid. When an unvisited land cell (\'1\') is encountered, increment the island counter and launch a traversal (BFS or DFS) to visit and mark all orthogonally connected land cells as water (\'0\') to prevent recounting.',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(M * N)',
    complexityAssumptions:
      'In-place sinking modifies grid cells directly, eliminating an explicit visited hash set. Worst-case recursion/queue space is O(M * N) if the entire grid is land.',
    pseudocode: `function numIslands(grid):
    if grid is empty: return 0
    count = 0
    for r from 0 to rows - 1:
        for c from 0 to cols - 1:
            if grid[r][c] == '1':
                count = count + 1
                sinkIsland(grid, r, c)
    return count

function sinkIsland(grid, r, c):
    if r < 0 or r >= rows or c < 0 or c >= cols or grid[r][c] != '1':
        return
    grid[r][c] = '0' // Sink visited land
    sinkIsland(grid, r + 1, c)
    sinkIsland(grid, r - 1, c)
    sinkIsland(grid, r, c + 1)
    sinkIsland(grid, r, c - 1)`,
    commonPitfalls: [
      'Checking diagonal neighbors; standard definition connects only horizontal and vertical neighbors.',
      'Sinking or marking visited after queueing in BFS, which leads to duplicate queue additions and memory limit exceeded.',
    ],
  },
  {
    problemId: 'prob_climbing_stairs',
    canonicalApproachName: '1D Dynamic Programming with Two Rolling Variables',
    dsaPattern: 'Fibonacci Recurrence / Constant-Space DP',
    intuition:
      'To reach step n, one must have arrived from either step n-1 (taking 1 step) or step n-2 (taking 2 steps). Thus, ways(n) = ways(n-1) + ways(n-2). Since each step depends only on the immediate prior two, maintain two rolling variables.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Base cases ways(1) = 1, ways(2) = 2. Rolling state variables eliminate the need for an O(N) array allocation.',
    pseudocode: `function climbStairs(n):
    if n <= 2:
        return n
    prev2 = 1 // ways to reach step 1
    prev1 = 2 // ways to reach step 2
    for i from 3 to n:
        current = prev1 + prev2
        prev2 = prev1
        prev1 = current
    return prev1`,
    commonPitfalls: [
      'Naively using plain recursion without memoization, producing an O(2^N) exponential call tree that times out for n > 35.',
      'Allocating a full DP array of size n + 1 when only the two preceding states are required.',
    ],
  },
  {
    problemId: 'prob_group_anagrams',
    canonicalApproachName: 'Hash Map Grouping by Canonical Character Count Tuple',
    dsaPattern: 'Canonical Hash Key Representation',
    intuition:
      'Strings that are anagrams of one another share identical character frequency profiles. For each word, construct a 26-element character frequency tuple (or sorted character string) to serve as a hash map key. Append the original string to the corresponding key bucket.',
    timeComplexity: 'O(N * K)',
    auxiliarySpaceComplexity: 'O(N * K)',
    complexityAssumptions:
      'N is the number of strings and K is the maximum string length. Using a 26-count key runs in O(K) per string; sorting each string runs in O(K log K). Map stores all strings.',
    pseudocode: `function groupAnagrams(strs):
    groups = empty HashMap() // key -> list of words
    for s in strs:
        count = array of 26 zeros
        for char in s:
            count[char - 'a'] = count[char - 'a'] + 1
        key = serializeTuple(count)
        if key not in groups:
            groups[key] = []
        groups[key].append(s)
    return values(groups)`,
    commonPitfalls: [
      'Sorting strings of length K creates an extra O(K log K) overhead compared to O(K) counting.',
      'Serializing count arrays into strings without delimiters (e.g. counts [1, 11] and [11, 1] colliding as "111").',
    ],
  },
  {
    problemId: 'prob_top_k_frequent',
    canonicalApproachName: 'Bucket Sort by Frequency Count',
    dsaPattern: 'Frequency Counting & Inverted Index Bucketing',
    intuition:
      'Count frequencies with a hash map in O(N). Because the frequency of any element is strictly bounded between 1 and N, allocate an array of N + 1 buckets where index f holds all numbers that occur exactly f times. Iterate backward from bucket N to collect the top k elements.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Bucket sort avoids comparison sorting, guaranteeing true linear time. Alternatively, a min-heap of size k achieves O(N log k) time and O(N + k) space.',
    pseudocode: `function topKFrequent(nums, k):
    counts = empty HashMap()
    for num in nums:
        counts[num] = counts.get(num, 0) + 1
    buckets = array of N + 1 empty lists
    for num, freq in counts:
        buckets[freq].append(num)
    result = []
    for freq from length(nums) down to 1:
        for num in buckets[freq]:
            result.append(num)
            if length(result) == k:
                return result
    return result`,
    commonPitfalls: [
      'Sorting all unique elements by frequency using standard sort, degrading runtime to O(N log N).',
      'Using a max-heap of size N (O(N + k log N)) when a min-heap of size k (O(N log k)) or bucket sort (O(N)) is strictly superior.',
    ],
  },
  {
    problemId: 'prob_three_sum',
    canonicalApproachName: 'Sorting Followed by Inward Two-Pointer Sweeps with Deduplication',
    dsaPattern: 'Sorted Two Pointers / Target Fixation',
    intuition:
      'Sort the array in non-decreasing order. Iterate through each element i as the fixed first number. For each i, find two remaining elements j and k such that nums[j] + nums[k] = -nums[i] using converging two pointers. Skip duplicate elements at both the outer and inner loops to prevent duplicate triplets.',
    timeComplexity: 'O(N^2)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Excludes output triplet list and internal sorting buffer space (which varies from O(1) to O(N) depending on language sort implementation).',
    pseudocode: `function threeSum(nums):
    sort(nums)
    result = []
    for i from 0 to length(nums) - 3:
        if i > 0 and nums[i] == nums[i - 1]:
            continue // Skip duplicate first number
        left = i + 1
        right = length(nums) - 1
        while left < right:
            total = nums[i] + nums[left] + nums[right]
            if total == 0:
                result.append([nums[i], nums[left], nums[right]])
                while left < right and nums[left] == nums[left + 1]: left = left + 1
                while left < right and nums[right] == nums[right - 1]: right = right - 1
                left = left + 1
                right = right - 1
            else if total < 0:
                left = left + 1
            else:
                right = right - 1
    return result`,
    commonPitfalls: [
      'Failing to skip duplicates on left and right pointers after finding a matching triplet, leading to duplicate entries in output.',
      'Using a hash set of stringified triplets to deduplicate, which adds severe memory and hashing overhead.',
    ],
  },
  {
    problemId: 'prob_container_with_most_water',
    canonicalApproachName: 'Inward Two Pointers Shrinking the Shorter Boundary',
    dsaPattern: 'Greedy Converging Pointers',
    intuition:
      'Water capacity is bounded by: (right - left) * min(height[left], height[right]). Moving the pointer pointing to the taller bar cannot possibly increase water volume, because width decreases while height remains bottlenecked by the shorter bar. Thus, greedily advance the shorter line inward.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single pass with two pointers converging from both boundaries. Zero auxiliary memory allocated.',
    pseudocode: `function maxArea(height):
    left = 0
    right = length(height) - 1
    maxWater = 0
    while left < right:
        h = min(height[left], height[right])
        w = right - left
        maxWater = max(maxWater, h * w)
        if height[left] < height[right]:
            left = left + 1
        else:
            right = right - 1
    return maxWater`,
    commonPitfalls: [
      'Moving both pointers simultaneously when their heights are equal; advancing either one is sufficient.',
      'Checking all pairs via nested loops (O(N^2)), causing TLE on arrays up to 10^5 elements.',
    ],
  },
  {
    problemId: 'prob_longest_substring_without_repeating',
    canonicalApproachName: 'Variable-Size Sliding Window with Last-Seen Index Map',
    dsaPattern: 'Sliding Window / Dynamic Left Bound Jump',
    intuition:
      'Expand a right pointer across the string. Maintain a map storing the most recent index where each character appeared. If the current character was previously seen within the current window bounds, jump the left pointer immediately to last_seen[char] + 1.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(min(N, Sigma))',
    complexityAssumptions:
      'Auxiliary space is bounded by the alphabet size |Sigma| (e.g. 128 for ASCII, 256 for extended ASCII) or string length N.',
    pseudocode: `function lengthOfLongestSubstring(s):
    lastSeen = empty HashMap()
    left = 0
    maxLength = 0
    for right from 0 to length(s) - 1:
        char = s[right]
        if char in lastSeen and lastSeen[char] >= left:
            left = lastSeen[char] + 1
        lastSeen[char] = right
        maxLength = max(maxLength, right - left + 1)
    return maxLength`,
    commonPitfalls: [
      'Jumping left backward: forgetting the condition lastSeen[char] >= left, causing the left bound to retreat to an earlier invalid position.',
      'Shrinking left one step at a time with a while-loop (which is still O(N) amortized, but slower than index jumps).',
    ],
  },
  {
    problemId: 'prob_longest_repeating_char_replacement',
    canonicalApproachName: 'Frequency-Constrained Sliding Window Tracking Max Count',
    dsaPattern: 'Sliding Window Invariant',
    intuition:
      'A window of length W is valid if we can replace at most k characters to make all characters identical. That requires: W - maxFrequency <= k. Expand right, incrementing frequency and updating the global maxFrequency. If the window becomes invalid, slide left forward by 1.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Uppercase English alphabet size is 26. Crucially, maxFrequency does not need to decrease when the window shifts, because only a window with a strictly larger maxFrequency can exceed our recorded maxLength.',
    pseudocode: `function characterReplacement(s, k):
    counts = array of 26 zeros
    left = 0
    maxFreq = 0
    maxLength = 0
    for right from 0 to length(s) - 1:
        counts[s[right] - 'A'] = counts[s[right] - 'A'] + 1
        maxFreq = max(maxFreq, counts[s[right] - 'A'])
        if (right - left + 1) - maxFreq > k:
            counts[s[left] - 'A'] = counts[s[left] - 'A'] - 1
            left = left + 1
        maxLength = max(maxLength, right - left + 1)
    return maxLength`,
    commonPitfalls: [
      'Rescanning the entire 26-count array to find the new maximum frequency whenever left advances, which is unnecessary and adds extra overhead.',
      'Shrinking left with a while loop when an if statement suffices to maintain the maximum valid window size.',
    ],
  },
  {
    problemId: 'prob_daily_temperatures',
    canonicalApproachName: 'Monotonic Decreasing Stack of Indices',
    dsaPattern: 'Monotonic Stack / Next Greater Element',
    intuition:
      'We seek the distance to the next warmer day for each element. Maintain a stack of indices with strictly decreasing temperatures. When a temperature higher than stack.top is encountered, pop the top index and calculate the waiting days as current_index - popped_index.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Every index is pushed to and popped from the stack at most once, yielding amortized O(1) operations per element.',
    pseudocode: `function dailyTemperatures(temperatures):
    n = length(temperatures)
    answer = array of size n initialized to 0
    stack = empty Stack() // stores indices
    for i from 0 to n - 1:
        while not stack.isEmpty() and temperatures[i] > temperatures[stack.peek()]:
            prevIndex = stack.pop()
            answer[prevIndex] = i - prevIndex
        stack.push(i)
    return answer`,
    commonPitfalls: [
      'Storing temperatures on the stack instead of indices, making it impossible to compute the day difference without a secondary structure.',
      'Popping when temperatures are equal: the problem asks for a strictly warmer day, so pop only when temperatures[i] > stack.top.',
    ],
  },
  {
    problemId: 'prob_eval_reverse_polish_notation',
    canonicalApproachName: 'Operand Stack Postfix Evaluation',
    dsaPattern: 'LIFO Stack Expression Parsing',
    intuition:
      'In postfix notation (Reverse Polish), operators follow their operands. Process tokens left to right: if a token is a number, push it onto the stack; if an operator, pop the right operand, pop the left operand, apply the operation, and push the result back.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Assumes a valid postfix expression with no division by zero. Stack holds at most N operands.',
    pseudocode: `function evalRPN(tokens):
    stack = empty Stack()
    for token in tokens:
        if token is "+":
            stack.push(stack.pop() + stack.pop())
        else if token is "*":
            stack.push(stack.pop() * stack.pop())
        else if token is "-":
            b = stack.pop()
            a = stack.pop()
            stack.push(a - b)
        else if token is "/":
            b = stack.pop()
            a = stack.pop()
            stack.push(truncateTowardZero(a / b))
        else:
            stack.push(toInt(token))
    return stack.pop()`,
    commonPitfalls: [
      'Reversing operand order on subtraction and division: the first popped value is operand B, and the second is operand A (evaluate A - B and A / B).',
      'Truncation toward zero in division: floor division (e.g. Python //) rounds toward negative infinity (-3 // 2 = -2), whereas the specification requires truncation toward zero (-3 / 2 = -1). Use int(a / b).',
    ],
  },
  {
    problemId: 'prob_search_2d_matrix',
    canonicalApproachName: 'Virtual 1D Binary Search via Coordinate Transformation',
    dsaPattern: 'Matrix Virtual Index Flattening',
    intuition:
      'Because each row is sorted and the first integer of each row is strictly greater than the last integer of the previous row, the entire m x n matrix can be viewed as a single contiguous sorted 1D array of size m * n. Convert a 1D index mid to 2D coordinates: row = mid // n, col = mid % n.',
    timeComplexity: 'O(log(M * N))',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Matrix has M rows and N columns. Coordinate mapping avoids allocating a 1D copy.',
    pseudocode: `function searchMatrix(matrix, target):
    if matrix is empty: return false
    m = rows(matrix)
    n = cols(matrix)
    left = 0
    right = (m * n) - 1
    while left <= right:
        mid = left + (right - left) // 2
        r = mid // n
        c = mid % n
        val = matrix[r][c]
        if val == target:
            return true
        else if val < target:
            left = mid + 1
        else:
            right = mid - 1
    return false`,
    commonPitfalls: [
      'Performing two sequential binary searches (row search then column search) which is correct O(log M + log N) but requires extra boundary handling compared to unified 1D mapping.',
      'Mixing up row and column dimensions in coordinate mapping (use mid // n for row, mid % n for column).',
    ],
  },
  {
    problemId: 'prob_find_min_rotated_sorted_array',
    canonicalApproachName: 'Binary Search Comparing Midpoint to Right Boundary',
    dsaPattern: 'Rotated Boundary Binary Search',
    intuition:
      'In a rotated sorted array without duplicates, the minimum element is the unique inflection point. Compare nums[mid] with nums[right]. If nums[mid] > nums[right], the pivot must lie strictly in the right half (left = mid + 1). Otherwise, the pivot is in the left half including mid (right = mid).',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'All elements are unique. When duplicates exist, worst-case degrades to O(N).',
    pseudocode: `function findMin(nums):
    left = 0
    right = length(nums) - 1
    while left < right:
        mid = left + (right - left) // 2
        if nums[mid] > nums[right]:
            left = mid + 1
        else:
            right = mid // mid could be the minimum
    return nums[left]`,
    commonPitfalls: [
      'Setting right = mid - 1 when nums[mid] <= nums[right], which accidentally discards mid when mid itself is the minimum element.',
      'Comparing nums[mid] with nums[left] instead of nums[right]; this fails on unrotated arrays where nums[mid] >= nums[left].',
    ],
  },
  {
    problemId: 'prob_merge_two_sorted_lists',
    canonicalApproachName: 'Iterative Two-Pointer Splice with Dummy Sentinel Node',
    dsaPattern: 'Dummy Sentinel / Pointer Merging',
    intuition:
      'Maintain a dummy head node to eliminate edge cases for the initial list head. Use a current pointer to stitch together the smaller of list1.val and list2.val at each step. When one list is exhausted, splice the entire remaining tail of the other list in O(1).',
    timeComplexity: 'O(N + M)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'N and M are node counts. Nodes are spliced in-place without allocating new list nodes.',
    pseudocode: `function mergeTwoLists(list1, list2):
    dummy = new ListNode(0)
    tail = dummy
    while list1 is not null and list2 is not null:
        if list1.val <= list2.val:
            tail.next = list1
            list1 = list1.next
        else:
            tail.next = list2
            list2 = list2.next
        tail = tail.next
    tail.next = list1 if list1 is not null else list2
    return dummy.next`,
    commonPitfalls: [
      'Traversing node-by-node even after one list becomes null; simply attach the non-null remainder in a single pointer assignment.',
      'Allocating new nodes instead of reconnecting existing next pointers.',
    ],
  },
  {
    problemId: 'prob_linked_list_cycle',
    canonicalApproachName: 'Floyd’s Cycle-Finding Algorithm (Fast & Slow Pointers)',
    dsaPattern: 'Tortoise and Hare Dual Pointers',
    intuition:
      'Initialize slow and fast pointers at the head. Slow advances 1 step at a time, while fast advances 2 steps. If a cycle exists, the distance between them shrinks by 1 on each step, guaranteeing they will collide inside the cycle without allocating any extra memory.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Operates in-place on existing list nodes. Avoids allocating an O(N) hash set of visited node references.',
    pseudocode: `function hasCycle(head):
    slow = head
    fast = head
    while fast is not null and fast.next is not null:
        slow = slow.next
        fast = fast.next.next
        if slow == fast:
            return true
    return false`,
    commonPitfalls: [
      'Null pointer dereference: forgetting to check both fast != null and fast.next != null in the loop condition.',
      'Comparing node values instead of node references/addresses (two distinct nodes can hold identical integer values).',
    ],
  },
  {
    problemId: 'prob_binary_tree_level_order',
    canonicalApproachName: 'Breadth-First Search with Level-Size Snapshot Queue',
    dsaPattern: 'Queue-Based BFS Level Order',
    intuition:
      'Traverse the tree layer by layer using a FIFO queue. At the beginning of each level, record the queue size (the count of nodes on that tier). Process exactly that many nodes in an inner loop, accumulating their values and enqueuing their non-null children.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(W)',
    complexityAssumptions:
      'W is the maximum tree width (at most N/2 nodes on the bottom level of a balanced tree).',
    pseudocode: `function levelOrder(root):
    if root is null: return []
    result = []
    queue = Queue([root])
    while not queue.isEmpty():
        levelSize = queue.size()
        currentLevel = []
        for i from 0 to levelSize - 1:
            node = queue.pop()
            currentLevel.append(node.val)
            if node.left is not null: queue.push(node.left)
            if node.right is not null: queue.push(node.right)
        result.append(currentLevel)
    return result`,
    commonPitfalls: [
      'Evaluating queue.size() dynamically inside the inner loop condition instead of snapshotting levelSize before the loop starts.',
      'Failing to handle an empty root, resulting in returning [[]] instead of [].',
    ],
  },
  {
    problemId: 'prob_diameter_of_binary_tree',
    canonicalApproachName: 'Bottom-Up Post-Order Depth-First Search with Enclosed Max Tracking',
    dsaPattern: 'Tree Path Aggregation DFS',
    intuition:
      'The longest path between any two nodes must peak at some highest common ancestor. For every node, the longest path passing through it is left_height + right_height. Compute node heights recursively from the bottom up while maintaining an external maxDiameter variable.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is tree height. Returns height to parent (1 + max(L, R)) while updating the global diameter with (L + R).',
    pseudocode: `function diameterOfBinaryTree(root):
    maxDiameter = 0

    function dfsHeight(node):
        if node is null: return 0
        leftH = dfsHeight(node.left)
        rightH = dfsHeight(node.right)
        maxDiameter = max(maxDiameter, leftH + rightH)
        return 1 + max(leftH, rightH)

    dfsHeight(root)
    return maxDiameter`,
    commonPitfalls: [
      'Assuming the diameter path must pass through the root node. In many trees, the longest path lies entirely within a deep subtree.',
      'Counting nodes instead of edges: diameter is measured in edge count (left_height + right_height).',
    ],
  },
  {
    problemId: 'prob_lca_bst',
    canonicalApproachName: 'Top-Down Traversal Exploiting BST Ordering Invariants',
    dsaPattern: 'BST Split Invariant',
    intuition:
      'Exploit the binary search tree property: all left descendants are smaller than root, and all right descendants are greater. Starting at root, if both p and q are strictly smaller, the LCA lies in the left subtree. If both are strictly greater, it lies in the right subtree. The first node where p and q split is the lowest common ancestor.',
    timeComplexity: 'O(H)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'H is tree height (O(log N) balanced, O(N) skewed). Iterative search uses zero extra space. Assumes p and q both exist in the tree.',
    pseudocode: `function lowestCommonAncestor(root, p, q):
    curr = root
    while curr is not null:
        if p.val < curr.val and q.val < curr.val:
            curr = curr.left
        else if p.val > curr.val and q.val > curr.val:
            curr = curr.right
        else:
            return curr // Split point is the LCA
    return null`,
    commonPitfalls: [
      'Treating the tree as a generic binary tree and using full recursive tree searches when BST ordering guarantees O(H) traversal.',
      'Checking curr.val == p.val or curr.val == q.val in separate branches; the else clause naturally covers this case.',
    ],
  },
  {
    problemId: 'prob_kth_smallest_bst',
    canonicalApproachName: 'In-Order Traversal with Early Termination Counter',
    dsaPattern: 'BST In-Order Sorted Property',
    intuition:
      'An in-order traversal (Left -> Node -> Right) of a Binary Search Tree visits values in strictly ascending numerical order. Perform an iterative in-order traversal using an explicit stack; decrement k upon each visited node and return immediately when k reaches zero.',
    timeComplexity: 'O(H + K)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'Traverses at most H + K nodes before halting. Stack auxiliary memory is bounded by tree height H.',
    pseudocode: `function kthSmallest(root, k):
    stack = empty Stack()
    curr = root
    while curr is not null or not stack.isEmpty():
        while curr is not null:
            stack.push(curr)
            curr = curr.left
        curr = stack.pop()
        k = k - 1
        if k == 0:
            return curr.val
        curr = curr.right
    return -1`,
    commonPitfalls: [
      'Traversing the entire tree into an array and indexing array[k - 1], which wastes O(N) time and space instead of terminating at the k-th element.',
      'Forgetting that k is 1-indexed.',
    ],
  },
  {
    problemId: 'prob_max_area_of_island',
    canonicalApproachName: 'Depth-First Search Component Size Accumulation with In-Place Sinking',
    dsaPattern: 'Connected Component Area / Grid Sinking',
    intuition:
      'Iterate through the grid. For each unvisited land cell (1), launch a DFS that returns 1 plus the sum of areas of its four neighbors, sinking visited cells to 0 to prevent re-exploration. Track the maximum area across all components.',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(M * N)',
    complexityAssumptions:
      'In-place sinking modifies grid. Call stack memory bounded by M * N in the worst case (grid consisting of a single large island).',
    pseudocode: `function maxAreaOfIsland(grid):
    maxArea = 0
    for r from 0 to rows - 1:
        for c from 0 to cols - 1:
            if grid[r][c] == 1:
                maxArea = max(maxArea, dfsArea(grid, r, c))
    return maxArea

function dfsArea(grid, r, c):
    if r < 0 or r >= rows or c < 0 or c >= cols or grid[r][c] != 1:
        return 0
    grid[r][c] = 0 // Sink
    return 1 + dfsArea(grid, r+1, c) + dfsArea(grid, r-1, c) + dfsArea(grid, r, c+1) + dfsArea(grid, r, c-1)`,
    commonPitfalls: [
      'Forgetting the base return of 1 for the current cell when summing neighbor areas.',
      'Failing to verify boundaries before indexing into grid[r][c].',
    ],
  },
  {
    problemId: 'prob_rotting_oranges',
    canonicalApproachName: 'Multi-Source Breadth-First Search Wave',
    dsaPattern: 'Simultaneous Multi-Source BFS',
    intuition:
      'Rot spreads simultaneously in all 4 directions from all rotten oranges at minute 0. Enqueue all initially rotten oranges and count all fresh oranges. Process the queue level by level; each level represents one minute elapsed. Decrement fresh count with each infected orange.',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(M * N)',
    complexityAssumptions:
      'Queue holds at most M * N coordinates. Every cell is visited at most once.',
    pseudocode: `function orangesRotting(grid):
    queue = empty Queue()
    freshCount = 0
    for r from 0 to rows - 1:
        for c from 0 to cols - 1:
            if grid[r][c] == 2: queue.push([r, c])
            else if grid[r][c] == 1: freshCount = freshCount + 1
    if freshCount == 0: return 0
    minutes = -1
    while not queue.isEmpty():
        minutes = minutes + 1
        for i from 0 to queue.size() - 1:
            [r, c] = queue.pop()
            for [dr, dc] in [[1,0], [-1,0], [0,1], [0,-1]]:
                nr = r + dr; nc = c + dc
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                    grid[nr][nc] = 2
                    freshCount = freshCount - 1
                    queue.push([nr, nc])
    return minutes if freshCount == 0 else -1`,
    commonPitfalls: [
      'Using DFS instead of BFS: DFS models sequential spread rather than simultaneous shortest-time propagation.',
      'Returning minutes when freshCount > 0 (isolated fresh oranges that can never be reached).',
      'Incrementing minutes when queue is already empty or when initial freshCount is 0.',
    ],
  },
  {
    problemId: 'prob_house_robber',
    canonicalApproachName: '1D Dynamic Programming with Two Rolling Variables',
    dsaPattern: 'Non-Adjacent Subset Selection DP',
    intuition:
      'For house i, you either rob it (earning nums[i] + max profit from house i-2) or skip it (earning max profit from house i-1). Thus: dp[i] = max(dp[i-1], nums[i] + dp[i-2]). Because each step requires only the previous two outcomes, two scalar variables suffice.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Rolling variables eliminate the O(N) array allocation. Input contains non-negative amounts.',
    pseudocode: `function rob(nums):
    prev2 = 0 // dp[i-2]
    prev1 = 0 // dp[i-1]
    for num in nums:
        current = max(prev1, num + prev2)
        prev2 = prev1
        prev1 = current
    return prev1`,
    commonPitfalls: [
      'Allocating a full DP array when only the last two values are needed.',
      'Misunderstanding the base case for an empty or single-house street.',
    ],
  },
  {
    problemId: 'prob_coin_change',
    canonicalApproachName: '1D Bottom-Up Dynamic Programming (Unbounded Knapsack)',
    dsaPattern: 'Unbounded Knapsack / Minimum State Aggregation',
    intuition:
      'Let dp[a] be the minimum coins required to make amount a. For each amount from 1 to amount, test every coin c: if c <= a and dp[a - c] is reachable, then dp[a] = min(dp[a], 1 + dp[a - c]).',
    timeComplexity: 'O(A * C)',
    auxiliarySpaceComplexity: 'O(A)',
    complexityAssumptions:
      'A is the target amount and C is the count of coin denominations. Array initialized to amount + 1 as sentinel infinity.',
    pseudocode: `function coinChange(coins, amount):
    dp = array of size (amount + 1) filled with (amount + 1)
    dp[0] = 0
    for a from 1 to amount:
        for coin in coins:
            if coin <= a:
                dp[a] = min(dp[a], 1 + dp[a - coin])
    return dp[amount] if dp[amount] <= amount else -1`,
    commonPitfalls: [
      'Greedy approach (always selecting the largest coin first) fails on canonical counterexamples such as coins = [1, 3, 4] for amount = 6 (greedy chooses 4+1+1 = 3 coins, whereas 3+3 = 2 coins is optimal).',
      'Using integer overflow when adding 1 to infinity sentinel.',
    ],
  },
  {
    problemId: 'prob_remove_nth_node_end',
    canonicalApproachName: 'Fast & Slow Pointers with N-Step Offset and Sentinel Node',
    dsaPattern: 'Fixed Offset Dual Pointers / Sentinel Head',
    intuition:
      'Advance a fast pointer n + 1 steps ahead of a slow pointer, starting both from a dummy sentinel node preceding head. Then advance both pointers in lockstep until fast reaches null; slow will land immediately before the node to be removed.',
    timeComplexity: 'O(L)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'L is list length. Single pass traversal with zero node allocations.',
    pseudocode: `function removeNthFromEnd(head, n):
    dummy = new ListNode(0)
    dummy.next = head
    fast = dummy
    slow = dummy
    for i from 0 to n:
        fast = fast.next
    while fast is not null:
        fast = fast.next
        slow = slow.next
    slow.next = slow.next.next // Delete target node
    return dummy.next`,
    commonPitfalls: [
      'Special-casing removal of the head node; using a dummy sentinel node seamlessly unifies head removal with internal node removal.',
      'Advancing fast only n steps instead of n + 1, causing slow to stop on the target node itself rather than the predecessor.',
    ],
  },
  {
    problemId: 'prob_course_schedule',
    canonicalApproachName: 'Topological Sort via Kahn’s Algorithm (In-Degree BFS)',
    dsaPattern: 'DAG Cycle Detection / Topological Sort',
    intuition:
      'A course schedule is feasible if and only if the prerequisite graph contains no directed cycles. Compute the in-degree (prerequisite count) of each course. Enqueue courses with 0 in-degree. When processing a course, decrement the in-degree of its dependents; if a dependent hits 0, enqueue it. If processed count == total courses, no cycle exists.',
    timeComplexity: 'O(V + E)',
    auxiliarySpaceComplexity: 'O(V + E)',
    complexityAssumptions:
      'V is numCourses and E is prerequisites count. Adjacency list and in-degree array require O(V + E) space.',
    pseudocode: `function canFinish(numCourses, prerequisites):
    adj = array of numCourses empty lists
    inDegree = array of numCourses zeros
    for [course, prereq] in prerequisites:
        adj[prereq].append(course)
        inDegree[course] = inDegree[course] + 1
    queue = Queue([c for c in 0..numCourses-1 if inDegree[c] == 0])
    processedCount = 0
    while not queue.isEmpty():
        c = queue.pop()
        processedCount = processedCount + 1
        for nextCourse in adj[c]:
            inDegree[nextCourse] = inDegree[nextCourse] - 1
            if inDegree[nextCourse] == 0:
                queue.push(nextCourse)
    return processedCount == numCourses`,
    commonPitfalls: [
      'Confusing edge direction: prerequisite -> course versus course -> prerequisite.',
      'Using DFS without 3-state tracking (unvisited, visiting, visited); a 2-state boolean visited array fails on cross-edges and falsely reports cycles.',
    ],
  },
  {
    problemId: 'prob_longest_increasing_subsequence',
    canonicalApproachName: 'Patience Sorting Binary Search on Tails Array',
    dsaPattern: 'Binary Search on Monotonic Subsequence Tails',
    intuition:
      'Maintain an array tails where tails[i] stores the smallest tail element of all increasing subsequences of length i + 1 found so far. For each number, binary search for its insertion position in tails: if it is larger than all elements, append it; otherwise replace the first element >= x.',
    timeComplexity: 'O(N log N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Binary search over tails array takes O(log N) per element. Array length of tails at the end is the maximum LIS length.',
    pseudocode: `function lengthOfLIS(nums):
    tails = []
    for num in nums:
        left = 0
        right = length(tails)
        while left < right:
            mid = left + (right - left) // 2
            if tails[mid] < num:
                left = mid + 1
            else:
                right = mid
        if left == length(tails):
            tails.append(num)
        else:
            tails[left] = num
    return length(tails)`,
    commonPitfalls: [
      'Believing tails holds the actual LIS subsequence elements; tails only preserves optimal endpoint bounds for length calculation.',
      'Using O(N^2) double-loop DP when O(N log N) patience sorting is expected in placement assessments.',
    ],
    alternativeTradeoffs:
      'Foundational O(N^2) DP (dp[i] = max(1 + dp[j] for j < i if nums[j] < nums[i])) is easier to reconstruct the actual sequence, but exceeds time limits on N > 10^4.',
  },
  {
    problemId: 'prob_search_rotated_sorted_array',
    canonicalApproachName: 'Binary Search Discerning Sorted Half',
    dsaPattern: 'Rotated Boundary Binary Search',
    intuition:
      'Even when rotated, splitting the array in half guarantees that at least one of the two halves ([left..mid] or [mid..right]) is strictly sorted. Check if target falls within the bounds of the sorted half; if it does, search there; otherwise search the other half.',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'All elements are distinct. Single pass interval halving with zero call stack overhead.',
    pseudocode: `function search(nums, target):
    left = 0
    right = length(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        if nums[left] <= nums[mid]: // Left half is normally sorted
            if nums[left] <= target and target < nums[mid]:
                right = mid - 1
            else:
                left = mid + 1
        else: // Right half is normally sorted
            if nums[mid] < target and target <= nums[right]:
                left = mid + 1
            else:
                right = mid - 1
    return -1`,
    commonPitfalls: [
      'Missing the <= comparison in nums[left] <= nums[mid], which fails on two-element intervals.',
      'Checking target bounds with < instead of <= at outer limits (nums[left] <= target).',
    ],
  },
  {
    problemId: 'prob_delete_node_bst',
    canonicalApproachName: 'Recursive Search with In-Order Successor Replacement',
    dsaPattern: 'BST Rebalancing & Invariant Preservation',
    intuition:
      'Search for the key using BST ordering. Once found: (1) if it is a leaf, return null; (2) if it has only one child, return that child; (3) if it has two children, find the in-order successor (minimum node in right subtree), replace root.val with successor.val, and recursively delete the successor from the right subtree.',
    timeComplexity: 'O(H)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is tree height. Call stack memory bounded by O(log N) for balanced trees and O(N) for degenerate trees.',
    pseudocode: `function deleteNode(root, key):
    if root is null: return null
    if key < root.val:
        root.left = deleteNode(root.left, key)
    else if key > root.val:
        root.right = deleteNode(root.right, key)
    else:
        if root.left is null: return root.right
        if root.right is null: return root.left
        successor = findMin(root.right)
        root.val = successor.val
        root.right = deleteNode(root.right, successor.val)
    return root

function findMin(node):
    while node.left is not null:
        node = node.left
    return node`,
    commonPitfalls: [
      'Deleting the successor node naively instead of recursively invoking deleteNode on the right subtree, which fails if the successor has a right child.',
      'Forgetting to reassign the returned subtree root to root.left or root.right.',
    ],
  },
  {
    problemId: 'prob_trapping_rain_water',
    canonicalApproachName: 'Two Pointers with Left/Right Maximum Water Levels',
    dsaPattern: 'Inward Two Pointers / Bottleneck Bounding',
    intuition:
      'Water trapped above bar i equals max(0, min(leftMax, rightMax) - height[i]). Two pointers converging inward allow O(1) space: if leftMax < rightMax, the bottleneck is guaranteed to be leftMax regardless of unseen internal bars, so process left and advance; otherwise process right.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single pass inward convergence. Eliminates the need for O(N) prefix and suffix maximum arrays.',
    pseudocode: `function trap(height):
    left = 0
    right = length(height) - 1
    leftMax = 0
    rightMax = 0
    totalWater = 0
    while left < right:
        if height[left] < height[right]:
            if height[left] >= leftMax:
                leftMax = height[left]
            else:
                totalWater = totalWater + (leftMax - height[left])
            left = left + 1
        else:
            if height[right] >= rightMax:
                rightMax = height[right]
            else:
                totalWater = totalWater + (rightMax - height[right])
            right = right - 1
    return totalWater`,
    commonPitfalls: [
      'Updating totalWater before updating leftMax/rightMax, resulting in negative water accumulation.',
      'Allocating two O(N) prefix and suffix arrays; while correct, interviewers expect the optimal O(1) space two-pointer derivation.',
    ],
  },
  {
    problemId: 'prob_min_window_substring',
    canonicalApproachName: 'Sliding Window with Frequency Map and Matched-Character Count',
    dsaPattern: 'Variable-Size Sliding Window / Frequency Invariant',
    intuition:
      'Count required character frequencies in t. Expand right pointer over s, maintaining a window frequency map and a matched counter of characters that satisfy their target frequency. Once matched == required, contract left pointer as far as possible while keeping window valid to find minimal length.',
    timeComplexity: 'O(N + M)',
    auxiliarySpaceComplexity: 'O(|Sigma|)',
    complexityAssumptions:
      'N = length(s), M = length(t). |Sigma| is the alphabet size (at most 52 for ASCII uppercase and lowercase letters).',
    pseudocode: `function minWindow(s, t):
    if length(t) == 0: return ""
    targetCounts = frequencyMap(t)
    windowCounts = empty Map()
    have = 0; need = size(targetCounts)
    res = [-1, -1]; resLen = infinity
    left = 0
    for right from 0 to length(s) - 1:
        c = s[right]
        windowCounts[c] = windowCounts.get(c, 0) + 1
        if c in targetCounts and windowCounts[c] == targetCounts[c]:
            have = have + 1
        while have == need:
            if (right - left + 1) < resLen:
                res = [left, right]
                resLen = right - left + 1
            windowCounts[s[left]] = windowCounts[s[left]] - 1
            if s[left] in targetCounts and windowCounts[s[left]] < targetCounts[s[left]]:
                have = have - 1
            left = left + 1
    return s[res[0]..res[1]] if resLen != infinity else ""`,
    commonPitfalls: [
      'Comparing have against total character count in t instead of distinct character types.',
      'Comparing windowCounts[c] >= targetCounts[c] instead of == when incrementing have, causing double increments.',
    ],
  },
  {
    problemId: 'prob_largest_rectangle_histogram',
    canonicalApproachName: 'Monotonic Increasing Stack with Virtual Boundaries',
    dsaPattern: 'Monotonic Stack / Width Extension',
    intuition:
      'For each bar, find the maximum rectangle where this bar is the shortest. Maintain a monotonic stack of (index, height) pairs. When a shorter bar is encountered, popped bars can no longer extend rightward: calculate area as popped_height * (current_index - start_index), where start_index extends backward to the popped bar’s position.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Each bar is pushed and popped at most once. Stack holds at most N elements.',
    pseudocode: `function largestRectangleArea(heights):
    maxArea = 0
    stack = empty Stack() // stores [index, height]
    for i from 0 to length(heights) - 1:
        start = i
        while not stack.isEmpty() and stack.peek().height > heights[i]:
            popped = stack.pop()
            maxArea = max(maxArea, popped.height * (i - popped.index))
            start = popped.index // Can extend backward
        stack.push([start, heights[i]])
    for [index, height] in stack:
        maxArea = max(maxArea, height * (length(heights) - index))
    return maxArea`,
    commonPitfalls: [
      'Forgetting to flush remaining bars in the stack after iterating through heights (these bars extend all the way to length(heights)).',
      'Using the popped bar’s original index instead of the pushed start index when computing width.',
    ],
  },
  {
    problemId: 'prob_binary_tree_max_path_sum',
    canonicalApproachName: 'Post-Order DFS Distinguishing Branch Gain from Full Arch Path',
    dsaPattern: 'Tree Path Sum DFS / Global Maximum Tracking',
    intuition:
      'A path cannot fork. At any node, the maximum arch path combining both children is: node.val + max(0, leftGain) + max(0, rightGain). Update the global maxPath with this arch. However, to its parent, the node can contribute at most ONE branch: node.val + max(0, max(leftGain, rightGain)).',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is tree height. Negative branch gains are pruned with max(0, gain). Handles negative node values correctly.',
    pseudocode: `function maxPathSum(root):
    maxSum = -infinity

    function dfs(node):
        if node is null: return 0
        leftGain = max(0, dfs(node.left))
        rightGain = max(0, dfs(node.right))
        currentArch = node.val + leftGain + rightGain
        maxSum = max(maxSum, currentArch)
        return node.val + max(leftGain, rightGain)

    dfs(root)
    return maxSum`,
    commonPitfalls: [
      'Allowing negative branch gains to degrade parent paths; clamp negative subtree gains to 0.',
      'Initializing maxSum to 0 instead of -infinity, which fails when all tree nodes contain negative integers.',
    ],
  },
  {
    problemId: 'prob_merge_k_sorted_lists',
    canonicalApproachName: 'Min-Heap Priority Queue (or Divide & Conquer Merge)',
    dsaPattern: 'K-Way Merging / Min-Heap',
    intuition:
      'Insert the head node of each of the k lists into a min-heap of size k. Repeatedly extract the minimum node, append it to the merged list, and push its next node into the heap until the heap is empty.',
    timeComplexity: 'O(N log K)',
    auxiliarySpaceComplexity: 'O(K)',
    complexityAssumptions:
      'N is the total number of nodes across all k lists. Min-heap contains at most k nodes simultaneously.',
    pseudocode: `function mergeKLists(lists):
    minHeap = empty PriorityQueue() // (val, node)
    for head in lists:
        if head is not null:
            minHeap.push(head)
    dummy = new ListNode(0)
    tail = dummy
    while not minHeap.isEmpty():
        node = minHeap.pop()
        tail.next = node
        tail = tail.next
        if node.next is not null:
            minHeap.push(node.next)
    return dummy.next`,
    commonPitfalls: [
      'Pairwise merging lists sequentially (list 1 with list 2, then with list 3...), which degrades to O(N * K) time.',
      'Tuple comparison collision in Python priority queues when node values are identical; include list index as tie-breaker.',
    ],
    alternativeTradeoffs:
      'Divide and conquer (merging lists in pairs in a binary tournament fashion) achieves identical O(N log K) time with O(1) auxiliary space (excluding recursion stack of O(log K)).',
  },
  {
    problemId: 'prob_median_two_sorted_arrays',
    canonicalApproachName: 'Binary Search on the Partition of the Smaller Array',
    dsaPattern: 'Dual-Array Partitioning Binary Search',
    intuition:
      'Partition array A into leftA/rightA and array B into leftB/rightB such that leftA + leftB contains half of the total elements. If max(leftA) <= min(rightB) and max(leftB) <= min(rightA), the correct partition is found. Binary search over the partition index of the smaller array.',
    timeComplexity: 'O(log(min(M, N)))',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Always perform binary search on the shorter array to ensure O(log(min(M, N))) runtime. Handles empty halves with -infinity and +infinity sentinels.',
    pseudocode: `function findMedianSortedArrays(A, B):
    if length(A) > length(B): return findMedianSortedArrays(B, A)
    m = length(A); n = length(B)
    left = 0; right = m
    while left <= right:
        i = (left + right) // 2
        j = (m + n + 1) // 2 - i
        maxLeftA = A[i - 1] if i > 0 else -infinity
        minRightA = A[i] if i < m else +infinity
        maxLeftB = B[j - 1] if j > 0 else -infinity
        minRightB = B[j] if j < n else +infinity
        if maxLeftA <= minRightB and maxLeftB <= minRightA:
            if (m + n) % 2 == 1:
                return max(maxLeftA, maxLeftB)
            return (max(maxLeftA, maxLeftB) + min(minRightA, minRightB)) / 2.0
        else if maxLeftA > minRightB:
            right = i - 1
        else:
            left = i + 1
    return 0.0`,
    commonPitfalls: [
      'Merging both arrays in O(M + N) time, violating the hard O(log(M + N)) asymptotic requirement.',
      'Index out of bounds when partition is at index 0 or length(A); use infinity sentinels to guard boundaries.',
    ],
  },
  {
    problemId: 'prob_word_ladder',
    canonicalApproachName: 'Breadth-First Search with Intermediate Pattern Buckets',
    dsaPattern: 'Shortest Path in Unweighted Graph / Pattern Bucketing',
    intuition:
      'View words as vertices in an unweighted graph where edges connect words differing by exactly 1 letter. Preprocess the word list into wildcard intermediate patterns (e.g. "hot" -> "*ot", "h*t", "ho*"). Standard BFS from beginWord guarantees finding the shortest transformation path.',
    timeComplexity: 'O(M^2 * N)',
    auxiliarySpaceComplexity: 'O(M^2 * N)',
    complexityAssumptions:
      'M is word length and N is word list size. Forming patterns takes O(M^2) per word. Graph pre-bucketing avoids comparing all word pairs in O(N^2 * M).',
    pseudocode: `function ladderLength(beginWord, endWord, wordList):
    if endWord not in wordList: return 0
    patterns = empty HashMap() // pattern -> list of words
    for word in wordList + [beginWord]:
        for j from 0 to length(word) - 1:
            pat = word[0..j-1] + "*" + word[j+1..]
            patterns[pat].append(word)
    queue = Queue([(beginWord, 1)])
    visited = Set([beginWord])
    while not queue.isEmpty():
        (word, level) = queue.pop()
        if word == endWord: return level
        for j from 0 to length(word) - 1:
            pat = word[0..j-1] + "*" + word[j+1..]
            for neighbor in patterns[pat]:
                if neighbor not in visited:
                    visited.add(neighbor)
                    queue.push((neighbor, level + 1))
    return 0`,
    commonPitfalls: [
      'Comparing every word against all others (O(N^2 * M)) leading to TLE when word list has 5,000 words.',
      'Using bidirectional BFS without swapping the smaller frontier, which loses the bidirectional search advantage.',
    ],
  },
  {
    problemId: 'prob_edit_distance',
    canonicalApproachName: '2D Dynamic Programming with Space-Optimized Rolling Rows',
    dsaPattern: 'String Alignment Dynamic Programming (Levenshtein)',
    intuition:
      'Let dp[i][j] be the minimum operations to convert word1[0..i-1] to word2[0..j-1]. If word1[i-1] == word2[j-1], no new operation is needed: dp[i][j] = dp[i-1][j-1]. Otherwise, take 1 plus the minimum of insert (dp[i][j-1]), delete (dp[i-1][j]), or replace (dp[i-1][j-1]).',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(min(M, N))',
    complexityAssumptions:
      'M and N are string lengths. Using two rolling rows achieves O(min(M, N)) space instead of full O(M * N) grid allocation.',
    pseudocode: `function minDistance(word1, word2):
    m = length(word1); n = length(word2)
    dp = array of size (n + 1) filled with j for j in 0..n
    for i from 1 to m:
        prev = dp[0]
        dp[0] = i
        for j from 1 to n:
            temp = dp[j]
            if word1[i - 1] == word2[j - 1]:
                dp[j] = prev
            else:
                dp[j] = 1 + min(dp[j], dp[j - 1], prev) // delete, insert, replace
            prev = temp
    return dp[n]`,
    commonPitfalls: [
      'Off-by-one errors in base case initialization (dp[0][j] = j and dp[i][0] = i represent converting to/from empty strings).',
      'Confusing which operation corresponds to which DP coordinate (insert is dp[i][j-1], delete is dp[i-1][j], replace is dp[i-1][j-1]).',
    ],
  },
  {
    problemId: 'prob_product_of_array_except_self',
    canonicalApproachName: 'Prefix and Suffix Running Products',
    dsaPattern: 'Prefix/Suffix Accumulation',
    intuition:
      'Calculate prefix products in a forward pass and accumulate suffix products in a backward pass directly into the output array to achieve O(1) auxiliary space.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Output array is excluded from auxiliary space per problem specification. N is the number of integers in nums.',
    pseudocode: `function productExceptSelf(nums):
    n = length(nums)
    output = array of size n filled with 1
    prefix = 1
    for i from 0 to n - 1:
        output[i] = prefix
        prefix *= nums[i]
    suffix = 1
    for i from n - 1 down to 0:
        output[i] *= suffix
        suffix *= nums[i]
    return output`,
    commonPitfalls: [
      'Attempting to compute the total product and divide, which crashes on zeros and violates the non-division constraint.',
      'Using separate prefix and suffix arrays when a single accumulator variable during backward traversal saves O(N) space.',
    ],
    alternativeTradeoffs:
      'Using explicit prefix and suffix arrays uses 2 * N auxiliary memory but is slightly more intuitive to debug.',
  },
  {
    problemId: 'prob_longest_consecutive_sequence',
    canonicalApproachName: 'Hash Set Intelligent Sequence Starting Point Search',
    dsaPattern: 'Set Membership & Local Sequence Exploration',
    intuition:
      'Insert all numbers into a hash set. Only begin counting sequence length from values where (x - 1) is not in the set, ensuring every sequence element is visited at most twice.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'O(1) average hash set lookups and insertions. Worst-case degenerate hash table is O(N^2).',
    pseudocode: `function longestConsecutive(nums):
    numSet = Set(nums)
    longest = 0
    for x in numSet:
        if (x - 1) not in numSet:
            current = x
            streak = 1
            while (current + 1) in numSet:
                current += 1
                streak += 1
            longest = max(longest, streak)
    return longest`,
    commonPitfalls: [
      'Checking every element regardless of whether it is a sequence start, resulting in O(N^2) worst-case time.',
      'Sorting the array first, which achieves O(N log N) time and violates the linear time requirement.',
    ],
  },
  {
    problemId: 'prob_encode_and_decode_strings',
    canonicalApproachName: 'Length-Prefixed Chunk Framing',
    dsaPattern: 'Chunked Stream Framing',
    intuition:
      'Prefix each string with its length followed by a delimiter (e.g. \'4#lint4#code\'). The decoder reads the length prefix to know exactly how many subsequent characters belong to the token.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'N is the total number of characters across all strings. Encoding and decoding take linear time.',
    pseudocode: `function encode(strs):
    encoded = ""
    for s in strs:
        encoded += string(length(s)) + "#" + s
    return encoded

function decode(s):
    strs = []
    i = 0
    while i < length(s):
        j = index of next '#' starting from i
        length = parse_int(s[i:j])
        strs.append(s[j + 1 : j + 1 + length])
        i = j + 1 + length
    return strs`,
    commonPitfalls: [
      'Using a single delimiter like comma or semicolon, which breaks when strings themselves contain that character.',
      'Not parsing multi-digit length headers correctly.',
    ],
  },
  {
    problemId: 'prob_majority_element',
    canonicalApproachName: 'Boyer-Moore Voting Algorithm',
    dsaPattern: 'Cancellation Voting Paradigm',
    intuition:
      'Maintain a candidate and a counter. Increment the counter when encountering the candidate and decrement when encountering a different element. The majority element is guaranteed to remain positive.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'A majority element is guaranteed to exist per problem precondition.',
    pseudocode: `function majorityElement(nums):
    candidate = None
    count = 0
    for x in nums:
        if count == 0:
            candidate = x
        count += (1 if x == candidate else -1)
    return candidate`,
    commonPitfalls: [
      'Using a hash map when O(1) auxiliary space is requested.',
      'Forgetting to verify the candidate in a second pass when majority existence is not strictly guaranteed.',
    ],
  },
  {
    problemId: 'prob_isomorphic_strings',
    canonicalApproachName: 'Dual Hash Map Bijective Projection',
    dsaPattern: 'Two-Way Character Mapping',
    intuition:
      'Maintain two mapping dictionaries (s -> t and t -> s) to ensure bijection so that no two distinct characters in s map to the same character in t.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Alphabet size is bounded (e.g., ASCII 256), yielding O(1) auxiliary space.',
    pseudocode: `function isIsomorphic(s, t):
    if length(s) != length(t): return false
    mapST = HashMap(); mapTS = HashMap()
    for i from 0 to length(s) - 1:
        c1 = s[i]; c2 = t[i]
        if (c1 in mapST and mapST[c1] != c2) or (c2 in mapTS and mapTS[c2] != c1):
            return false
        mapST[c1] = c2; mapTS[c2] = c1
    return true`,
    commonPitfalls: [
      'Only mapping s -> t without checking t -> s, allowing multiple characters to collapse into a single target character (e.g. \'badc\' and \'baba\').',
      'Assuming character sets are strictly lowercase English letters without considering full ASCII.',
    ],
  },
  {
    problemId: 'prob_first_missing_positive',
    canonicalApproachName: 'Index as Hash Key Cycle In-Place Placement',
    dsaPattern: 'Cyclic Sorting / In-Place Bucket Hashing',
    intuition:
      'For an array of length N, the answer must lie in [1, N + 1]. Swap each integer x in [1, N] to its target index x - 1 until all possible positive integers reside at their home positions.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'In-place modification of the input array is permitted. Each number is swapped at most twice.',
    pseudocode: `function firstMissingPositive(nums):
    n = length(nums)
    for i from 0 to n - 1:
        while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
            target = nums[i] - 1
            swap(nums[i], nums[target])
    for i from 0 to n - 1:
        if nums[i] != i + 1:
            return i + 1
    return n + 1`,
    commonPitfalls: [
      'Infinite loops when swapping duplicates (nums[nums[i] - 1] == nums[i]).',
      'Failing to handle negative numbers or numbers greater than N appropriately.',
    ],
  },
  {
    problemId: 'prob_squares_of_a_sorted_array',
    canonicalApproachName: 'Two-Pointer Inward Comparison',
    dsaPattern: 'Opposing Two-Pointer Inward Scan',
    intuition:
      'The largest squares originate from either extreme negative values on the far left or large positive values on the far right. Use two pointers at both ends and fill the result backwards.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Output array is excluded from auxiliary space accounting.',
    pseudocode: `function sortedSquares(nums):
    n = length(nums)
    res = array of size n
    left = 0; right = n - 1; pos = n - 1
    while left <= right:
        if abs(nums[left]) > abs(nums[right]):
            res[pos] = nums[left] * nums[left]
            left += 1
        else:
            res[pos] = nums[right] * nums[right]
            right -= 1
        pos -= 1
    return res`,
    commonPitfalls: [
      'Squaring elements and then sorting in O(N log N) time instead of using linear two-pointer scanning.',
      'Filling the result array from left to right instead of right to left.',
    ],
  },
  {
    problemId: 'prob_remove_duplicates_sorted_array',
    canonicalApproachName: 'Slow-Fast Pointer In-Place Partition',
    dsaPattern: 'Read/Write Boundary Pointers',
    intuition:
      'Use a slow pointer to maintain the boundary of unique elements and a fast pointer to discover new values. When nums[fast] != nums[slow], advance slow and overwrite.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Array is already sorted in non-decreasing order.',
    pseudocode: `function removeDuplicates(nums):
    if length(nums) == 0: return 0
    slow = 0
    for fast from 1 to length(nums) - 1:
        if nums[fast] != nums[slow]:
            slow += 1
            nums[slow] = nums[fast]
    return slow + 1`,
    commonPitfalls: [
      'Allocating additional arrays when the problem specifies strictly O(1) in-place modification.',
      'Returning the last index instead of the count (slow + 1).',
    ],
  },
  {
    problemId: 'prob_four_sum',
    canonicalApproachName: 'Sorted Dual-Loop with Two-Pointer Inward Search',
    dsaPattern: 'k-Sum Reduction',
    intuition:
      'Sort the array. Fix the first two numbers with nested loops and solve the remaining two-sum subproblem using two converging pointers, skipping duplicate values at all four levels.',
    timeComplexity: 'O(N^3)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Auxiliary space excludes output array storage; sorting takes O(N log N) or O(log N) stack space.',
    pseudocode: `function fourSum(nums, target):
    sort(nums); n = length(nums); res = []
    for i from 0 to n - 4:
        if i > 0 and nums[i] == nums[i - 1]: continue
        for j from i + 1 to n - 3:
            if j > i + 1 and nums[j] == nums[j - 1]: continue
            left = j + 1; right = n - 1
            while left < right:
                s = nums[i] + nums[j] + nums[left] + nums[right]
                if s == target:
                    res.append([nums[i], nums[j], nums[left], nums[right]])
                    left += 1; right -= 1
                    while left < right and nums[left] == nums[left - 1]: left += 1
                    while left < right and nums[right] == nums[right + 1]: right -= 1
                elif s < target: left += 1
                else: right -= 1
    return res`,
    commonPitfalls: [
      'Integer 32-bit overflow when summing four large values in typed languages (use 64-bit int).',
      'Failing to skip duplicates across both outer loops and two-pointer inner loops.',
    ],
  },
  {
    problemId: 'prob_sort_colors',
    canonicalApproachName: 'Dutch National Flag Three-Way Partitioning',
    dsaPattern: 'Three-Pointer In-Place Segmentation',
    intuition:
      'Maintain three pointers: low (boundary for 0s), mid (current scanning cursor), and high (boundary for 2s). Swap 0s to low, 2s to high, and advance mid on 1s.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single-pass algorithm with constant auxiliary memory.',
    pseudocode: `function sortColors(nums):
    low = 0; mid = 0; high = length(nums) - 1
    while mid <= high:
        if nums[mid] == 0:
            swap(nums[low], nums[mid])
            low += 1; mid += 1
        elif nums[mid] == 1:
            mid += 1
        else:
            swap(nums[mid], nums[high])
            high -= 1`,
    commonPitfalls: [
      'Advancing mid after swapping with high, which fails because the element swapped from high has not yet been inspected.',
      'Using two-pass counting sort when a single pass in-place partition is required.',
    ],
  },
  {
    problemId: 'prob_valid_palindrome_ii',
    canonicalApproachName: 'Greedy Two-Pointer with Single Mismatch Branching',
    dsaPattern: 'Two-Pointer Branch Verification',
    intuition:
      'Scan inward with two pointers. Upon encountering the first character mismatch (s[left] != s[right]), test whether the remaining substring without s[left] or without s[right] forms a valid palindrome.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'At most two checks of remaining substrings are performed, maintaining linear runtime.',
    pseudocode: `function validPalindrome(s):
    left = 0; right = length(s) - 1
    while left < right:
        if s[left] != s[right]:
            return isPalindrome(s, left + 1, right) or isPalindrome(s, left, right - 1)
        left += 1; right -= 1
    return true

function isPalindrome(s, l, r):
    while l < r:
        if s[l] != s[r]: return false
        l += 1; r -= 1
    return true`,
    commonPitfalls: [
      'Greedily deciding which character to delete without exploring both deletion branches when a mismatch occurs.',
      'Creating new string slices in recursion, triggering extra O(N) memory allocations.',
    ],
  },
  {
    problemId: 'prob_permutation_in_string',
    canonicalApproachName: 'Fixed-Size Sliding Window Character Frequency Matching',
    dsaPattern: 'Fixed-Length Frequency Vector Window',
    intuition:
      'A substring is a permutation of s1 if and only if its character counts match s1 exactly. Slide a window of size len(s1) across s2, updating character frequencies incrementally.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Character frequency arrays have fixed size 26 for English lowercase letters.',
    pseudocode: `function checkInclusion(s1, s2):
    if length(s1) > length(s2): return false
    c1 = array of size 26; c2 = array of size 26
    for i in 0..length(s1)-1:
        c1[s1[i] - 'a'] += 1; c2[s2[i] - 'a'] += 1
    matches = count of matching indices between c1 and c2
    for i in length(s1)..length(s2)-1:
        if matches == 26: return true
        // slide window: add s2[i], remove s2[i - length(s1)]
        // update matches count
    return matches == 26`,
    commonPitfalls: [
      'Comparing entire 26-element arrays on every step, leading to unnecessary 26 * N operations instead of tracking match counts in O(1).',
      'Failing to handle strings where len(s1) > len(s2).',
    ],
  },
  {
    problemId: 'prob_minimum_size_subarray_sum',
    canonicalApproachName: 'Dynamic Expand-and-Shrink Sliding Window',
    dsaPattern: 'Greedy Contraction Window',
    intuition:
      'Expand the right boundary to accumulate sum until currentSum >= target. Then contract from the left as much as possible while maintaining currentSum >= target, recording minimal window length.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'All array elements are positive integers, which guarantees monotonicity.',
    pseudocode: `function minSubArrayLen(target, nums):
    left = 0; currentSum = 0; minLen = infinity
    for right from 0 to length(nums) - 1:
        currentSum += nums[right]
        while currentSum >= target:
            minLen = min(minLen, right - left + 1)
            currentSum -= nums[left]
            left += 1
    return 0 if minLen == infinity else minLen`,
    commonPitfalls: [
      'Assuming the window approach works when negative numbers are present (negative numbers require prefix sums + monotonic deque).',
      'Returning infinity instead of 0 when no valid subarray satisfies the condition.',
    ],
  },
  {
    problemId: 'prob_sliding_window_maximum',
    canonicalApproachName: 'Monotonic Decreasing Deque',
    dsaPattern: 'Monotonic Sliding Window Deque',
    intuition:
      'Maintain indices in a double-ended queue such that values are strictly decreasing. Evict elements smaller than the incoming value from the back, and evict out-of-window indices from the front.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(K)',
    complexityAssumptions:
      'Each element index enters and leaves the deque at most once, guaranteeing amortized linear time.',
    pseudocode: `function maxSlidingWindow(nums, k):
    q = Deque() // stores indices
    res = []
    for i from 0 to length(nums) - 1:
        if not q.isEmpty() and q.front() < i - k + 1:
            q.popFront()
        while not q.isEmpty() and nums[q.back()] < nums[i]:
            q.popBack()
        q.pushBack(i)
        if i >= k - 1:
            res.append(nums[q.front()])
    return res`,
    commonPitfalls: [
      'Using a max-heap resulting in O(N log K) time with difficult lazy deletions.',
      'Storing values instead of indices in the deque, making it impossible to detect when elements slide out of the window.',
    ],
  },
  {
    problemId: 'prob_longest_subarray_after_deleting_one',
    canonicalApproachName: 'At Most One Zero Sliding Window Contraction',
    dsaPattern: 'Constrained Invariant Window',
    intuition:
      'Maintain a sliding window that contains at most one zero. Expand right boundary; whenever zeros exceed 1, increment left boundary until zeros count drops back to 1.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single pass two-pointer traversal with zero auxiliary allocations.',
    pseudocode: `function longestSubarray(nums):
    left = 0; zeros = 0; maxLen = 0
    for right from 0 to length(nums) - 1:
        if nums[right] == 0: zeros += 1
        while zeros > 1:
            if nums[left] == 0: zeros -= 1
            left += 1
        maxLen = max(maxLen, right - left) // one element must be deleted
    return maxLen`,
    commonPitfalls: [
      'Forgetting that you must delete exactly one element, so an array of all ones of length N yields N - 1, not N.',
      'Resetting the left pointer completely instead of advancing it gradually.',
    ],
  },
  {
    problemId: 'prob_substring_with_concatenation_all_words',
    canonicalApproachName: 'Word-Stride Multi-Offset Sliding Window',
    dsaPattern: 'Chunked Fixed-Stride Hash Window',
    intuition:
      'Since all words have identical length L, run L separate sliding windows with step size L starting at offsets 0, 1, ..., L - 1, matching words via frequency hash map.',
    timeComplexity: 'O(N * L)',
    auxiliarySpaceComplexity: 'O(M * L)',
    complexityAssumptions:
      'N = length of s, M = number of words, L = length of each word.',
    pseudocode: `function findSubstring(s, words):
    if empty(s) or empty(words): return []
    wordLen = length(words[0]); numWords = length(words)
    totalLen = wordLen * numWords
    wordCount = frequency map of words
    res = []
    for offset from 0 to wordLen - 1:
        left = offset; currentMap = HashMap(); count = 0
        for right from offset to length(s) - wordLen step wordLen:
            w = s[right : right + wordLen]
            if w in wordCount:
                currentMap[w] = currentMap.get(w, 0) + 1
                count += 1
                while currentMap[w] > wordCount[w]:
                    leftW = s[left : left + wordLen]
                    currentMap[leftW] -= 1
                    count -= 1
                    left += wordLen
                if count == numWords:
                    res.append(left)
            else:
                currentMap.clear(); count = 0; left = right + wordLen
    return res`,
    commonPitfalls: [
      'Re-hashing every substring from scratch yielding O(N * M * L) time and causing time limits to be exceeded.',
      'Forgetting to check all possible remainder offsets (0 to wordLen - 1).',
    ],
  },
  {
    problemId: 'prob_generate_parentheses',
    canonicalApproachName: 'Constrained Recursive Backtracking with Balance Counters',
    dsaPattern: 'Stack-Invariant Backtracking',
    intuition:
      'Track open and closed count invariants: an opening parenthesis can be added if open < n; a closing parenthesis can only be added if closed < open.',
    timeComplexity: 'O(4^N / sqrt(N))',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Time bound is the N-th Catalan number C_n. Recursion depth is 2 * N.',
    pseudocode: `function generateParenthesis(n):
    res = []
    function backtrack(s, openCount, closeCount):
        if length(s) == 2 * n:
            res.append(s); return
        if openCount < n:
            backtrack(s + '(', openCount + 1, closeCount)
        if closeCount < openCount:
            backtrack(s + ')', openCount, closeCount + 1)
    backtrack('', 0, 0)
    return res`,
    commonPitfalls: [
      'Generating all 2^(2N) strings and validating afterwards with a stack, which is exponentially slower than pruning invalid branches early.',
      'Allowing closeCount to exceed openCount, generating ill-formed parentheses.',
    ],
  },
  {
    problemId: 'prob_car_fleet',
    canonicalApproachName: 'Reverse Position Sort with Arrival Time Monotonic Stack',
    dsaPattern: 'Monotonic Time Collision Stack',
    intuition:
      'Sort cars by starting position descending. Calculate arrival time (target - pos) / speed for each car. A car behind catches up if its arrival time is <= the car in front, merging into its fleet.',
    timeComplexity: 'O(N log N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Sorting dominant step. Cars cannot pass each other; fleets move at the speed of the slowest car.',
    pseudocode: `function carFleet(target, position, speed):
    cars = pair(position, speed) sorted by position descending
    stack = []
    for p, s in cars:
        time = (target - p) / s
        if empty(stack) or time > stack.top():
            stack.push(time)
    return length(stack)`,
    commonPitfalls: [
      'Sorting ascending instead of descending, which makes downstream collision detection difficult.',
      'Using integer division when computing arrival times, causing precision truncation errors.',
    ],
  },
  {
    problemId: 'prob_online_stock_span',
    canonicalApproachName: 'Monotonically Decreasing (Price, Span) Stack',
    dsaPattern: 'Monotonic Aggregate Stack',
    intuition:
      'Store pairs of (price, span) on a monotonic stack. When next(price) arrives, pop all previous prices <= price and accumulate their spans into current span.',
    timeComplexity: 'O(1) amortized',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Each price is pushed onto and popped from the stack at most once over N operations.',
    pseudocode: `class StockSpanner:
    constructor():
        this.stack = [] // [(price, span)]
    function next(price):
        span = 1
        while not this.stack.isEmpty() and this.stack.top().price <= price:
            span += this.stack.pop().span
        this.stack.push((price, span))
        return span`,
    commonPitfalls: [
      'Re-scanning past prices linearly in O(N) per query, leading to O(N^2) total time.',
      'Failing to accumulate spans when popping previous elements.',
    ],
  },
  {
    problemId: 'prob_baseball_game',
    canonicalApproachName: 'Sequential Stack Simulation',
    dsaPattern: 'LIFO History Manipulation',
    intuition:
      'Use a stack to maintain valid past scores. \'+\' pushes the sum of the top two scores, \'D\' doubles the top score, \'C\' pops the top score, and numbers push directly.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'All input operations are guaranteed to be valid according to game rules.',
    pseudocode: `function calPoints(operations):
    stack = []
    for op in operations:
        if op == '+':
            stack.push(stack[-1] + stack[-2])
        elif op == 'D':
            stack.push(stack[-1] * 2)
        elif op == 'C':
            stack.pop()
        else:
            stack.push(parse_int(op))
    return sum(stack)`,
    commonPitfalls: [
      'Mutating previous elements when \'+\' is called instead of pushing a new element.',
      'String to integer parsing issues with negative integers.',
    ],
  },
  {
    problemId: 'prob_remove_all_adjacent_duplicates',
    canonicalApproachName: 'Top-of-Stack Comparison and Cancellation',
    dsaPattern: 'Adjacent Element Stack Annihilation',
    intuition:
      'Iterate through the string with a stack. If the current character matches the stack\'s top, pop it (annihilating the adjacent pair). Otherwise push it.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'N is string length. Building the final string from the stack takes O(N) time.',
    pseudocode: `function removeDuplicates(s):
    stack = []
    for ch in s:
        if not empty(stack) and stack.top() == ch:
            stack.pop()
        else:
            stack.push(ch)
    return join(stack, '')`,
    commonPitfalls: [
      'Using string concatenation in a loop without a stack/array, causing O(N^2) time complexity in immutable string languages.',
      'Using recursive regex replacements leading to stack overflow.',
    ],
  },
  {
    problemId: 'prob_koko_eating_bananas',
    canonicalApproachName: 'Binary Search on Monotonic Feasibility Solution Space',
    dsaPattern: 'Binary Search on Predicate Function',
    intuition:
      'Eating speed k has a monotonic feasibility property: if speed k is sufficient to finish in h hours, any speed > k is also sufficient. Binary search k in [1, max(piles)].',
    timeComplexity: 'O(N log(max(P)))',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'N is number of piles, P is pile sizes. Hours calculation uses ceiling division ceil(pile / k).',
    pseudocode: `function minEatingSpeed(piles, h):
    low = 1; high = max(piles); ans = high
    while low <= high:
        mid = low + (high - low) // 2
        hours = sum(ceil(p / mid) for p in piles)
        if hours <= h:
            ans = mid
            high = mid - 1
        else:
            low = mid + 1
    return ans`,
    commonPitfalls: [
      'Setting low = 0 causing division by zero on mid = 0.',
      'Integer truncation instead of ceiling division when calculating required hours.',
    ],
  },
  {
    problemId: 'prob_find_peak_element',
    canonicalApproachName: 'Gradient Binary Search / Local Maxima Convergence',
    dsaPattern: 'Monotonic Slope Traversal',
    intuition:
      'Compare mid to mid + 1. If nums[mid] < nums[mid + 1], an upward slope guarantees a peak exists to the right. Otherwise a peak exists at or to the left.',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Boundary conditions nums[-1] = nums[n] = -infinity are given.',
    pseudocode: `function findPeakElement(nums):
    low = 0; high = length(nums) - 1
    while low < high:
        mid = low + (high - low) // 2
        if nums[mid] < nums[mid + 1]:
            low = mid + 1
        else:
            high = mid
    return low`,
    commonPitfalls: [
      'Using low <= high with high = mid - 1, which risks skipping the peak when nums[mid] is the local maximum.',
      'Linear scan in O(N) instead of logarithmic binary search.',
    ],
  },
  {
    problemId: 'prob_first_bad_version',
    canonicalApproachName: 'Lower Bound Binary Search on Boolean Transition Boundary',
    dsaPattern: 'Boundary Binary Search',
    intuition:
      'Versions form a sorted boolean array [F, F, ..., F, T, T, ..., T]. Search for the lower bound transition point where isBadVersion(v) first returns true.',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'API call isBadVersion is O(1) time.',
    pseudocode: `function firstBadVersion(n):
    low = 1; high = n
    while low < high:
        mid = low + (high - low) // 2
        if isBadVersion(mid):
            high = mid
        else:
            low = mid + 1
    return low`,
    commonPitfalls: [
      'Integer overflow from (low + high) // 2 in 32-bit languages; use low + (high - low) // 2.',
      'Advancing high = mid - 1 when mid is bad, which can skip the first bad version.',
    ],
  },
  {
    problemId: 'prob_search_insert_position',
    canonicalApproachName: 'Standard Bisect-Left Binary Insertion Index Search',
    dsaPattern: 'Bisect Left Partitioning',
    intuition:
      'Find the index of the first element >= target. When binary search terminates with low > high, low points precisely to the correct insertion index.',
    timeComplexity: 'O(log N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Array contains distinct sorted integers.',
    pseudocode: `function searchInsert(nums, target):
    low = 0; high = length(nums) - 1
    while low <= high:
        mid = low + (high - low) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return low`,
    commonPitfalls: [
      'Returning -1 when element is not found instead of the insertion index low.',
      'Off-by-one errors when inserting at the very beginning or end of the array.',
    ],
  },
  {
    problemId: 'prob_split_array_largest_sum',
    canonicalApproachName: 'Binary Search over Capacity Range with Greedy Feasibility Testing',
    dsaPattern: 'Capacity Bisection Search',
    intuition:
      'The answer must fall between max(nums) (single largest element) and sum(nums) (entire array in 1 split). Binary search the target maximum capacity, greedily counting required subarrays.',
    timeComplexity: 'O(N log(sum(nums)))',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'All numbers are non-negative integers. Greedy packing is optimal for verifying capacity.',
    pseudocode: `function splitArray(nums, k):
    low = max(nums); high = sum(nums); ans = high
    while low <= high:
        mid = low + (high - low) // 2
        if canSplit(nums, k, mid):
            ans = mid
            high = mid - 1
        else:
            low = mid + 1
    return ans

function canSplit(nums, k, maxCap):
    splits = 1; curSum = 0
    for x in nums:
        if curSum + x > maxCap:
            splits += 1; curSum = x
        else:
            curSum += x
    return splits <= k`,
    commonPitfalls: [
      'Setting lower bound to 0 instead of max(nums), which causes impossible subarray partitions.',
      'Using full 2D dynamic programming O(N^2 * k) which exceeds time limits on large inputs.',
    ],
  },
  {
    problemId: 'prob_reorder_list',
    canonicalApproachName: 'Find Midpoint + Reverse Second Half + Alternating Merge',
    dsaPattern: 'Three-Stage List Decomposition',
    intuition:
      'Decompose into three subroutines: find middle with slow/fast pointers, reverse the second half in-place, and merge the two halves by interleaving nodes.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Strictly O(1) auxiliary pointer manipulation in-place without node re-allocation.',
    pseudocode: `function reorderList(head):
    if head == null or head.next == null: return
    // 1. Find midpoint
    slow = head; fast = head
    while fast != null and fast.next != null:
        slow = slow.next; fast = fast.next.next
    // 2. Reverse second half
    prev = null; curr = slow.next; slow.next = null
    while curr != null:
        nextTemp = curr.next; curr.next = prev; prev = curr; curr = nextTemp
    // 3. Interleave
    first = head; second = prev
    while second != null:
        t1 = first.next; t2 = second.next
        first.next = second; second.next = t1
        first = t1; second = t2`,
    commonPitfalls: [
      'Failing to disconnect the first half from the second half (slow.next = null), creating infinite pointer cycles.',
      'Allocating arrays to store nodes rather than manipulating references in O(1) space.',
    ],
  },
  {
    problemId: 'prob_copy_list_with_random_pointer',
    canonicalApproachName: 'Interweaving Nodes In-Place (or Hash Map Node Mapping)',
    dsaPattern: 'Interleaved Deep Clone',
    intuition:
      'Insert each cloned node directly after its original node. Then copy random pointers (curr.next.random = curr.random.next). Finally, untangle the interweaved list into original and cloned lists.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Interweaving method achieves O(1) auxiliary space (excluding the newly created cloned nodes).',
    pseudocode: `function copyRandomList(head):
    if head == null: return null
    // Pass 1: weave clone nodes
    curr = head
    while curr != null:
        copy = new Node(curr.val, curr.next, null)
        curr.next = copy; curr = copy.next
    // Pass 2: assign random pointers
    curr = head
    while curr != null:
        if curr.random != null: curr.next.random = curr.random.next
        curr = curr.next.next
    // Pass 3: unweave
    dummy = new Node(0); copyCurr = dummy; curr = head
    while curr != null:
        copyCurr.next = curr.next
        curr.next = curr.next.next
        copyCurr = copyCurr.next; curr = curr.next
    return dummy.next`,
    commonPitfalls: [
      'Attempting to copy random pointers in a single naive pass before all destination nodes exist.',
      'Failing to restore the original list\'s next pointers during unweaving.',
    ],
  },
  {
    problemId: 'prob_add_two_numbers',
    canonicalApproachName: 'Dummy Head Single-Pass Traversal with Carry Propagation',
    dsaPattern: 'Arithmetic Carry Simulation',
    intuition:
      'Traverse both lists simultaneously while tracking carry = sum // 10 and digit = sum % 10. Append new nodes to a dummy head sentinel until both lists and the carry are exhausted.',
    timeComplexity: 'O(max(N, M))',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Auxiliary space is O(1) excluding newly created return list nodes.',
    pseudocode: `function addTwoNumbers(l1, l2):
    dummy = new ListNode(0); curr = dummy; carry = 0
    while l1 != null or l2 != null or carry != 0:
        v1 = l1.val if l1 != null else 0
        v2 = l2.val if l2 != null else 0
        total = v1 + v2 + carry
        carry = total // 10
        curr.next = new ListNode(total % 10)
        curr = curr.next
        if l1 != null: l1 = l1.next
        if l2 != null: l2 = l2.next
    return dummy.next`,
    commonPitfalls: [
      'Forgetting to create a final node when the loop terminates with carry = 1 (e.g. 5 + 5 = 10).',
      'Converting linked lists to native integers, which triggers integer overflow on 100-digit lists.',
    ],
  },
  {
    problemId: 'prob_middle_of_the_linked_list',
    canonicalApproachName: 'Tortoise and Hare Fast-Slow Pointers',
    dsaPattern: 'Two-Speed Pointer Traversal',
    intuition:
      'Advance slow by 1 step and fast by 2 steps. When fast reaches the end, slow is situated precisely at the middle node (or the second middle node for even lengths).',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single traversal pass without auxiliary storage.',
    pseudocode: `function middleNode(head):
    slow = head; fast = head
    while fast != null and fast.next != null:
        slow = slow.next
        fast = fast.next.next
    return slow`,
    commonPitfalls: [
      'Checking fast.next.next without first ensuring fast.next != null, throwing a null pointer exception.',
      'Using two passes (count length then advance) when a single pass suffices.',
    ],
  },
  {
    problemId: 'prob_reverse_nodes_in_k_group',
    canonicalApproachName: 'Iterative k-Block Lookahead and Reversal Splicing',
    dsaPattern: 'Segmented In-Place List Inversion',
    intuition:
      'Use a dummy head. For each group, verify that at least k nodes remain. If so, reverse the k-node segment in-place and splice the reversed segment into the chain.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Strictly O(1) auxiliary memory without recursion.',
    pseudocode: `function reverseKGroup(head, k):
    dummy = new ListNode(0, head); groupPrev = dummy
    while true:
        kth = getKth(groupPrev, k)
        if kth == null: break
        groupNext = kth.next
        prev = kth.next; curr = groupPrev.next
        while curr != groupNext:
            tmp = curr.next; curr.next = prev; prev = curr; curr = tmp
        tmp = groupPrev.next; groupPrev.next = kth; groupPrev = tmp
    return dummy.next`,
    commonPitfalls: [
      'Reversing the remainder tail when fewer than k nodes remain (problem mandates leaving remainder untouched).',
      'Losing reference to the segment following the k-group before reversing.',
    ],
  },
  {
    problemId: 'prob_same_tree',
    canonicalApproachName: 'Simultaneous Recursive Depth-First Traversal',
    dsaPattern: 'Structural Tree Equivalence Check',
    intuition:
      'Two trees are identical if both roots are null, or both roots are non-null with matching values and their left and right subtrees are recursively identical.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is tree height; worst-case skewed tree call stack is O(N).',
    pseudocode: `function isSameTree(p, q):
    if p == null and q == null: return true
    if p == null or q == null: return false
    if p.val != q.val: return false
    return isSameTree(p.left, q.left) and isSameTree(p.right, q.right)`,
    commonPitfalls: [
      'Attempting to compare serialized in-order strings without null sentinels, which produces false positives on different tree shapes.',
      'Forgetting the base case when one node is null and the other is not.',
    ],
  },
  {
    problemId: 'prob_subtree_of_another_tree',
    canonicalApproachName: 'Recursive Subtree Matching with Tree Traversal',
    dsaPattern: 'Nested Tree Verification',
    intuition:
      'For each node in root, check if the tree rooted at this node is identical to subRoot using the same-tree subroutine. If not, recurse on left and right children.',
    timeComplexity: 'O(N * M)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'N = nodes in root, M = nodes in subRoot. Can be optimized to O(N + M) using tree serialization + KMP.',
    pseudocode: `function isSubtree(root, subRoot):
    if subRoot == null: return true
    if root == null: return false
    if isSameTree(root, subRoot): return true
    return isSubtree(root.left, subRoot) or isSubtree(root.right, subRoot)`,
    commonPitfalls: [
      'Returning true if root.val == subRoot.val without verifying the entire subtree structure.',
      'Assuming a subtree can be an arbitrary subset of descendants rather than extending all the way to leaves.',
    ],
  },
  {
    problemId: 'prob_binary_tree_right_side_view',
    canonicalApproachName: 'Level-Order BFS Queue Tail Collection (or Reverse Preorder DFS)',
    dsaPattern: 'Level-By-Level Boundary Extraction',
    intuition:
      'Traverse the tree level-by-level using a queue. The last node processed in each level corresponds to the visible rightmost node at that depth.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(W)',
    complexityAssumptions:
      'W is maximum tree width; worst-case complete binary tree has W = N / 2.',
    pseudocode: `function rightSideView(root):
    if root == null: return []
    res = []; queue = Queue([root])
    while not queue.isEmpty():
        levelSize = queue.size()
        for i from 0 to levelSize - 1:
            node = queue.pop()
            if i == levelSize - 1: res.append(node.val)
            if node.left != null: queue.push(node.left)
            if node.right != null: queue.push(node.right)
    return res`,
    commonPitfalls: [
      'Always traversing only the right child (root.right), which fails when the right subtree is shorter than the left subtree.',
      'Using DFS without tracking current depth vs output length.',
    ],
  },
  {
    problemId: 'prob_count_good_nodes_in_binary_tree',
    canonicalApproachName: 'DFS Traversal with Running Ancestor Maximum',
    dsaPattern: 'Path-State Propagation',
    intuition:
      'Perform a pre-order traversal propagating the maximum value encountered along the path from root. If node.val >= maxVal, increment count and update maxVal.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'H is tree height; recursion stack is O(H).',
    pseudocode: `function goodNodes(root):
    function dfs(node, maxVal):
        if node == null: return 0
        isGood = 1 if node.val >= maxVal else 0
        newMax = max(maxVal, node.val)
        return isGood + dfs(node.left, newMax) + dfs(node.right, newMax)
    return dfs(root, root.val)`,
    commonPitfalls: [
      'Initializing the initial max value to 0 instead of root.val or -infinity, failing on all-negative node values.',
      'Propagating maxVal by reference instead of passing by value down each child path.',
    ],
  },
  {
    problemId: 'prob_serialize_and_deserialize_binary_tree',
    canonicalApproachName: 'Preorder Traversal with Explicit Null Sentinels',
    dsaPattern: 'Deterministic Tree Codec',
    intuition:
      'Serialize using preorder traversal, writing \'N\' for null children. During deserialization, consume tokens sequentially: each node reconstructs its left subtree then right subtree recursively.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'Each node is visited once during encoding and decoding.',
    pseudocode: `function serialize(root):
    res = []
    function dfs(node):
        if node == null: res.append('N'); return
        res.append(string(node.val))
        dfs(node.left); dfs(node.right)
    dfs(root)
    return join(res, ',')

function deserialize(data):
    tokens = split(data, ',')
    i = 0
    function build():
        nonlocal i
        if tokens[i] == 'N': i += 1; return null
        node = new TreeNode(parse_int(tokens[i]))
        i += 1
        node.left = build()
        node.right = build()
        return node
    return build()`,
    commonPitfalls: [
      'Omitting null sentinels, which makes preorder strings ambiguous for different tree structures.',
      'Using string splitting on every recursive call instead of consuming an iterator or array index.',
    ],
  },
  {
    problemId: 'prob_insert_into_bst',
    canonicalApproachName: 'Iterative or Recursive BST Descent',
    dsaPattern: 'BST Pointer Insertion',
    intuition:
      'Compare val with current node. If val < node.val, traverse left; if left is null, insert. Otherwise traverse right; if right is null, insert.',
    timeComplexity: 'O(H)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'H is tree height; O(1) space with iterative traversal.',
    pseudocode: `function insertIntoBST(root, val):
    if root == null: return new TreeNode(val)
    curr = root
    while true:
        if val < curr.val:
            if curr.left == null: curr.left = new TreeNode(val); break
            curr = curr.left
        else:
            if curr.right == null: curr.right = new TreeNode(val); break
            curr = curr.right
    return root`,
    commonPitfalls: [
      'Overcomplicating with AVL rebalancing when standard BST insertion without tree rotation is requested.',
      'Failing to handle an empty root edge case.',
    ],
  },
  {
    problemId: 'prob_search_in_bst',
    canonicalApproachName: 'Directional BST Descent',
    dsaPattern: 'Binary Search Tree Lookup',
    intuition:
      'Leverage BST ordering: if target < curr.val go left, if target > curr.val go right, otherwise return curr.',
    timeComplexity: 'O(H)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'H is tree height; O(1) space iteratively.',
    pseudocode: `function searchBST(root, val):
    curr = root
    while curr != null and curr.val != val:
        curr = curr.left if val < curr.val else curr.right
    return curr`,
    commonPitfalls: [
      'Searching both left and right subtrees like an unconstrained binary tree instead of pruning via BST invariant.',
      'Using recursive call stack memory when a simple while loop uses O(1) space.',
    ],
  },
  {
    problemId: 'prob_bst_iterator',
    canonicalApproachName: 'Controlled Partial In-Order Stack Traversal',
    dsaPattern: 'Explicit Controlled DFS Stack Iterator',
    intuition:
      'Push all left descendants onto a stack. When next() is called, pop the top node, push all left descendants of its right child, and return node.val.',
    timeComplexity: 'O(1) amortized',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'Each node is pushed and popped exactly once across all next() calls. Memory bound is strictly tree height H.',
    pseudocode: `class BSTIterator:
    constructor(root):
        this.stack = []
        this.pushAllLeft(root)
    function pushAllLeft(node):
        while node != null:
            this.stack.push(node); node = node.left
    function next():
        node = this.stack.pop()
        this.pushAllLeft(node.right)
        return node.val
    function hasNext():
        return not this.stack.isEmpty()`,
    commonPitfalls: [
      'Flattening the entire tree into an array in constructor, which violates the O(H) auxiliary memory constraint.',
      'Forgetting to push all left descendants of the right child after popping.',
    ],
  },
  {
    problemId: 'prob_convert_sorted_array_to_bst',
    canonicalApproachName: 'Divide and Conquer Median Root Construction',
    dsaPattern: 'Recursive Median Tree Partitioning',
    intuition:
      'Pick the middle element as root to ensure equal division of nodes. Recursively construct the left subtree from the left subarray and the right subtree from the right subarray.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(log N)',
    complexityAssumptions:
      'Balanced tree construction ensures call stack height is O(log N).',
    pseudocode: `function sortedArrayToBST(nums):
    function build(l, r):
        if l > r: return null
        mid = l + (r - l) // 2
        root = new TreeNode(nums[mid])
        root.left = build(l, mid - 1)
        root.right = build(mid + 1, r)
        return root
    return build(0, length(nums) - 1)`,
    commonPitfalls: [
      'Passing array slices instead of index pointers, causing O(N log N) time and memory overhead.',
      'Off-by-one errors when setting subarray bounds (mid - 1 and mid + 1).',
    ],
  },
  {
    problemId: 'prob_range_sum_of_bst',
    canonicalApproachName: 'Pruned Depth-First Traversal Using BST Bounds',
    dsaPattern: 'Bound-Pruned BST Traversal',
    intuition:
      'If node.val < low, all elements in its left subtree are strictly < low, so prune left. If node.val > high, prune right. Otherwise add node.val and explore both subtrees.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(H)',
    complexityAssumptions:
      'In the worst case visits all nodes in range; pruned traversal avoids exploring irrelevant subtrees.',
    pseudocode: `function rangeSumBST(root, low, high):
    if root == null: return 0
    if root.val < low:
        return rangeSumBST(root.right, low, high)
    if root.val > high:
        return rangeSumBST(root.left, low, high)
    return root.val + rangeSumBST(root.left, low, high) + rangeSumBST(root.right, low, high)`,
    commonPitfalls: [
      'Unconditionally visiting both left and right children, missing the pruning efficiency guaranteed by BST invariants.',
      'Using strict inequalities instead of inclusive bounds [low, high].',
    ],
  },
  {
    problemId: 'prob_clone_graph',
    canonicalApproachName: 'Graph Traversal (BFS/DFS) with Old-to-New Node Hash Map',
    dsaPattern: 'Graph Deep Clone with Visited Registry',
    intuition:
      'Use a hash map mapping original node pointers to newly created cloned node pointers. When visiting neighbors, either link the existing clone or recurse to create it.',
    timeComplexity: 'O(V + E)',
    auxiliarySpaceComplexity: 'O(V)',
    complexityAssumptions:
      'V is number of vertices, E is number of edges. Map stores every node once.',
    pseudocode: `function cloneGraph(node):
    if node == null: return null
    clones = HashMap()
    function dfs(n):
        if n in clones: return clones[n]
        copy = new Node(n.val)
        clones[n] = copy
        for neighbor in n.neighbors:
            copy.neighbors.append(dfs(neighbor))
        return copy
    return dfs(node)`,
    commonPitfalls: [
      'Infinite recursion cycles on cyclic undirected graphs without a visited hash map.',
      'Creating duplicate clone nodes for the same original node across different traversal paths.',
    ],
  },
  {
    problemId: 'prob_pacific_atlantic_water_flow',
    canonicalApproachName: 'Reverse Multi-Source DFS/BFS from Ocean Boundaries',
    dsaPattern: 'Reverse Multi-Source Inundation',
    intuition:
      'Instead of testing each cell downward, reverse flow upward from ocean borders. Start DFS/BFS from Pacific border and Atlantic border into adjacent cells with equal or greater height.',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(M * N)',
    complexityAssumptions:
      'M rows, N columns. Visited matrices for Pacific and Atlantic prevent re-visiting cells.',
    pseudocode: `function pacificAtlantic(heights):
    m = rows; n = cols; pac = Set(); atl = Set()
    function dfs(r, c, visited):
        visited.add((r, c))
        for dr, dc in [(1,0),(-1,0),(0,1),(0,-1)]:
            nr = r + dr; nc = c + dc
            if 0 <= nr < m and 0 <= nc < n and (nr, nc) not in visited:
                if heights[nr][nc] >= heights[r][c]:
                    dfs(nr, nc, visited)
    for c in 0..n-1: dfs(0, c, pac); dfs(m - 1, c, atl)
    for r in 0..m-1: dfs(r, 0, pac); dfs(r, n - 1, atl)
    return [cell for cell in pac if cell in atl]`,
    commonPitfalls: [
      'Searching downwards from every cell independently resulting in O((M*N)^2) time limit exceeded.',
      'Checking heights[nr][nc] <= heights[r][c] instead of >= when moving backwards from the ocean.',
    ],
  },
  {
    problemId: 'prob_surrounded_regions',
    canonicalApproachName: 'Border \'O\' Flood Fill followed by Matrix Inversion',
    dsaPattern: 'Boundary Uncapturable Marker Traversal',
    intuition:
      'Any \'O\' connected to the border cannot be captured. Traverse from all border \'O\'s marking them safe (e.g. \'T\'). Then flip remaining \'O\'s to \'X\' and revert \'T\'s back to \'O\'.',
    timeComplexity: 'O(M * N)',
    auxiliarySpaceComplexity: 'O(M * N)',
    complexityAssumptions:
      'Recursion call stack is at most M * N in the worst-case snake path.',
    pseudocode: `function solve(board):
    m = rows; n = cols
    function dfs(r, c):
        if r < 0 or r >= m or c < 0 or c >= n or board[r][c] != 'O': return
        board[r][c] = 'T'
        dfs(r+1, c); dfs(r-1, c); dfs(r, c+1); dfs(r, c-1)
    for r in 0..m-1: dfs(r, 0); dfs(r, n - 1)
    for c in 0..n-1: dfs(0, c); dfs(m - 1, c)
    for r in 0..m-1:
        for c in 0..n-1:
            if board[r][c] == 'O': board[r][c] = 'X'
            elif board[r][c] == 'T': board[r][c] = 'O'`,
    commonPitfalls: [
      'Searching inward from interior \'O\'s trying to verify if borders are reached, which is complex and error-prone.',
      'Failing to restore border-connected regions back to \'O\'.',
    ],
  },
  {
    problemId: 'prob_course_schedule_ii',
    canonicalApproachName: 'Kahn\'s Algorithm In-Degree BFS (Topological Sort)',
    dsaPattern: 'Topological Sort / DAG Linearization',
    intuition:
      'Build an adjacency list and in-degree array. Enqueue all courses with in-degree 0. As each course is dequeued, append it to the order and decrement neighbors\' in-degrees, enqueuing new zero-degree nodes.',
    timeComplexity: 'O(V + E)',
    auxiliarySpaceComplexity: 'O(V + E)',
    complexityAssumptions:
      'V = numCourses, E = length of prerequisites. Graph cycle detection is automatic if output order length < V.',
    pseudocode: `function findOrder(numCourses, prerequisites):
    adj = array of lists; inDegree = array of size numCourses
    for u, v in prerequisites: adj[v].append(u); inDegree[u] += 1
    q = Queue([i for i in 0..numCourses-1 if inDegree[i] == 0])
    order = []
    while not q.isEmpty():
        c = q.pop()
        order.append(c)
        for nxt in adj[c]:
            inDegree[nxt] -= 1
            if inDegree[nxt] == 0: q.push(nxt)
    return order if length(order) == numCourses else []`,
    commonPitfalls: [
      'Reversing the edge direction (prerequisite v must be completed before u).',
      'Returning a partial ordering when a cycle prevents completing all courses.',
    ],
  },
  {
    problemId: 'prob_find_if_path_exists_in_graph',
    canonicalApproachName: 'Breadth-First Search (or Disjoint Set Union) Reachability',
    dsaPattern: 'Connected Component Reachability',
    intuition:
      'Starting at source, explore connected vertices using BFS with a visited set. If destination is visited during the traversal, return true; if the queue empties without finding it, return false.',
    timeComplexity: 'O(V + E)',
    auxiliarySpaceComplexity: 'O(V)',
    complexityAssumptions:
      'V is number of vertices, E is number of edges.',
    pseudocode: `function validPath(n, edges, source, destination):
    if source == destination: return true
    adj = HashMap(); visited = Set([source])
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    q = Queue([source])
    while not q.isEmpty():
        curr = q.pop()
        if curr == destination: return true
        for nxt in adj[curr]:
            if nxt not in visited:
                visited.add(nxt); q.push(nxt)
    return false`,
    commonPitfalls: [
      'Failing to build bi-directional edges for an undirected graph.',
      'Forgetting the trivial edge case where source == destination.',
    ],
  },
  {
    problemId: 'prob_min_cost_climbing_stairs',
    canonicalApproachName: 'Dynamic Programming Recurrence with Two State Variables',
    dsaPattern: 'Constant-Space 1D DP',
    intuition:
      'Let dp[i] be the minimum cost to reach step i. Recurrence: dp[i] = cost[i] + min(dp[i-1], dp[i-2]). We only need the last two values, yielding O(1) space.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Single pass iteration through cost array.',
    pseudocode: `function minCostClimbingStairs(cost):
    first = cost[0]; second = cost[1]
    for i from 2 to length(cost) - 1:
        curr = cost[i] + min(first, second)
        first = second; second = curr
    return min(first, second)`,
    commonPitfalls: [
      'Forgetting that you can pay the cost of step n - 1 or step n - 2 to reach the top beyond the array.',
      'Allocating an O(N) array when two scalar variables suffice.',
    ],
  },
  {
    problemId: 'prob_house_robber_ii',
    canonicalApproachName: 'Circular Array Decomposition into Two Linear DP Runs',
    dsaPattern: 'Circular Reduction to Linear DP',
    intuition:
      'Because house 0 and house n - 1 are adjacent, you cannot rob both. Decompose into two linear House Robber subproblems: max of robbing houses 0..n-2 and houses 1..n-1.',
    timeComplexity: 'O(N)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Runs two passes of the linear O(N) house robber algorithm in O(1) space.',
    pseudocode: `function rob(nums):
    if length(nums) == 1: return nums[0]
    return max(robLinear(nums[0 : -1]), robLinear(nums[1 : ]))

function robLinear(nums):
    r1 = 0; r2 = 0
    for n in nums:
        temp = max(n + r1, r2)
        r1 = r2; r2 = temp
    return r2`,
    commonPitfalls: [
      'Forgetting the single house edge case (length(nums) == 1) where slicing produces an empty array.',
      'Using complex modular arithmetic in DP states instead of decomposing into two disjoint linear subproblems.',
    ],
  },
  {
    problemId: 'prob_longest_palindromic_substring',
    canonicalApproachName: 'Expand Around Centers for Odd and Even Palindromes',
    dsaPattern: 'Center Expansion Paradigm',
    intuition:
      'A palindrome mirrors around its center. There are 2N - 1 possible centers (N single characters and N - 1 pairs). Expand outward from each center while characters match.',
    timeComplexity: 'O(N^2)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Space is O(1) excluding the returned substring slice.',
    pseudocode: `function longestPalindrome(s):
    start = 0; maxLen = 0
    function expand(l, r):
        while l >= 0 and r < length(s) and s[l] == s[r]:
            l -= 1; r += 1
        return r - l - 1
    for i from 0 to length(s) - 1:
        len1 = expand(i, i)       // odd length
        len2 = expand(i, i + 1)   // even length
        l = max(len1, len2)
        if l > maxLen:
            maxLen = l
            start = i - (l - 1) // 2
    return s[start : start + maxLen]`,
    commonPitfalls: [
      'Only checking odd-length centers (i, i) and missing even-length palindromes like \'abba\'.',
      'Using a full 2D DP table O(N^2) memory which triggers memory allocation overhead on large strings.',
    ],
  },
  {
    problemId: 'prob_palindromic_substrings',
    canonicalApproachName: 'Expand Around Center Radius Counting',
    dsaPattern: 'Radial Symmetry Expansion',
    intuition:
      'Expand around each of the 2N - 1 centers (i, i) and (i, i+1). Each valid expansion step corresponds to exactly one unique palindromic substring.',
    timeComplexity: 'O(N^2)',
    auxiliarySpaceComplexity: 'O(1)',
    complexityAssumptions:
      'Counting in-place without generating or storing substring copies.',
    pseudocode: `function countSubstrings(s):
    count = 0
    function countPalindromes(l, r):
        c = 0
        while l >= 0 and r < length(s) and s[l] == s[r]:
            c += 1; l -= 1; r += 1
        return c
    for i from 0 to length(s) - 1:
        count += countPalindromes(i, i)
        count += countPalindromes(i, i + 1)
    return count`,
    commonPitfalls: [
      'Checking all O(N^2) substrings with an O(N) palindrome check for O(N^3) overall time.',
      'Forgetting single-character substrings are valid palindromes.',
    ],
  },
  {
    problemId: 'prob_word_break',
    canonicalApproachName: 'Boolean 1D DP Array with Prefix Substring Lookup in Hash Set',
    dsaPattern: 'Segmentability DP with Hash Set',
    intuition:
      'Let dp[i] be true if s[0:i] can be segmented. For each position i, test all words in the dictionary: if s[i - len(w) : i] == w and dp[i - len(w)] is true, then dp[i] = true.',
    timeComplexity: 'O(N * M * K)',
    auxiliarySpaceComplexity: 'O(N)',
    complexityAssumptions:
      'N = string length, M = dictionary size, K = average word length.',
    pseudocode: `function wordBreak(s, wordDict):
    dp = array of size (length(s) + 1) filled with false
    dp[0] = true
    for i from 1 to length(s):
        for w in wordDict:
            if i >= length(w) and dp[i - length(w)] and s[i - length(w) : i] == w:
                dp[i] = true; break
    return dp[length(s)]`,
    commonPitfalls: [
      'Using pure recursion without memoization leading to exponential O(2^N) time limit exceeded on cases like \'aaaaaab\' with [\'a\', \'aa\'].',
      'Off-by-one errors in dp index sizing (dp needs size N + 1 with dp[0] = true).',
    ],
  },

];

/**
 * Fast O(1) lookup map from problem ID to its verified educational editorial.
 */
export const PROBLEM_EDITORIALS_MAP: ReadonlyMap<string, ProblemEditorial> = new Map(
  PROBLEM_EDITORIALS.map((ed) => [ed.problemId, ed])
);

/**
 * Retrieve the curated educational editorial for a problem by ID.
 * Returns undefined if no editorial exists (triggering graceful UI fallback).
 */
export function getProblemEditorial(problemId: string): ProblemEditorial | undefined {
  return PROBLEM_EDITORIALS_MAP.get(problemId);
}
